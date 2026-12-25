interface AirportData {
    ident: string;
    icao: string | null;
    name: string;
    type: number;
    coords: { lat: number; lng: number };
}

class AirportsLayer {
    private airportLayers: ol.layer.Vector[] = [];
    private selectedLayer: ol.layer.Vector | null = null;
    private popup: ol.Overlay | null = null;
    private popupContent: HTMLElement | null = null;
    private styleCache: { [key: string]: ol.style.Style[] } = {};

    public addLayers() {
        const group = layers.getArray().find(layer => layer.get('name') === 'airports') as ol.layer.Group;
        const categories = [
            { name: 'airports_large', title: 'Large Airports', url: '/api/data/airports/large' },
            { name: 'airports_medium', title: 'Medium Airports', url: '/api/data/airports/medium' },
            { name: 'airports_small', title: 'Small Airports', url: '/api/data/airports/small' },
            { name: 'airports_tiny', title: 'Tiny Airports', url: '/api/data/airports/tiny' },
            { name: 'airports_heliports', title: 'Heliports', url: '/api/data/airports/heliports' }
        ];

        categories.forEach(category => {
            const source = new ol.source.Vector();
            const layer = new ol.layer.Vector({
                source: source,
                // @ts-ignore
                name: category.name,
                title: category.title,
                type: 'overlay',
                visible: false,
                zIndex: 98,
                style: feature => this.getStyle(feature as ol.Feature)
            });
            let loaded = false;
            let loading = false;
            layer.on('change:visible', () => {
                if (!layer.getVisible()) {
                    if (this.selectedLayer === layer) this.hidePopup();
                    return;
                }
                if (loaded || loading) return;
                loading = true;
                $.getJSON(category.url, (data: AirportData[]) => {
                    if (!Array.isArray(data)) {
                        console.error('Invalid airport data from ' + category.url);
                        return;
                    }
                    source.addFeatures(data.filter(item => item && item.coords &&
                        Number.isFinite(item.coords.lat) && Number.isFinite(item.coords.lng))
                        .map(item => new ol.Feature({
                            geometry: new ol.geom.Point(ol.proj.fromLonLat([item.coords.lng, item.coords.lat])),
                            code: item.icao || item.ident || '',
                            icao: item.icao,
                            airportName: item.name,
                            airportType: item.type
                        })));
                    loaded = true;
                }).fail(() => console.error('Failed to load airports from ' + category.url))
                    .always(() => { loading = false; });
            });
            this.airportLayers.push(layer);
            group.getLayers().push(layer);
        });
    }

    public mapInit() {
        const container = document.createElement('div');
        container.className = 'airport-popup';
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'airport-popup-close';
        close.setAttribute('aria-label', 'Close airport information');
        close.textContent = '×';
        this.popupContent = document.createElement('div');
        container.appendChild(close);
        container.appendChild(this.popupContent);
        this.popup = new ol.Overlay({ element: container, positioning: 'bottom-center', offset: [0, -12] });
        OLMap.addOverlay(this.popup);
        close.addEventListener('click', () => this.hidePopup());

        let pointerSet = false;
        OLMap.on('pointermove', (evt: any) => {
            let over = false;
            if (!evt.dragging) {
                over = OLMap.hasFeatureAtPixel(evt.pixel, {
                    layerFilter: (layer: any) => this.airportLayers.indexOf(layer) >= 0 && layer.getVisible(),
                    hitTolerance: 3
                });
            }
            if (over !== pointerSet) {
                pointerSet = over;
                (OLMap.getTargetElement() as HTMLElement).style.cursor = over ? 'pointer' : '';
            }
        });

        eventTarget.addEventListener(eventTypes.mapClick, (event: Event) => {
            const detail = (event as CustomEvent).detail;
            this.hidePopup();
            if (detail.hex) return;
            const mapEvent = detail.event as ol.MapBrowserEvent;
            OLMap.forEachFeatureAtPixel(mapEvent.pixel, (feature: any, layer: any) => {
                if (!layer || this.airportLayers.indexOf(layer) < 0) return undefined;
                this.showPopup(feature as ol.Feature, layer as ol.layer.Vector);
                return true;
            }, { layerFilter: (layer: any) => this.airportLayers.indexOf(layer) >= 0, hitTolerance: 3 });
        });
    }

    private getStyle(feature: ol.Feature): ol.style.Style[] {
        const code = feature.get('code') as string;
        const heliport = feature.get('airportType') === 5;
        const key = (heliport ? 'heliport:' : 'airport:') + code;
        if (!this.styleCache[key]) {
            const styles = [new ol.style.Style({
                image: new ol.style.Circle({
                    radius: 8,
                    stroke: new ol.style.Stroke({ color: 'black', width: 3 }),
                    fill: new ol.style.Fill({ color: 'rgba(0,0,0,0.01)' })
                }),
                text: new ol.style.Text({
                    text: code,
                    font: '700 10px Roboto, sans-serif',
                    offsetY: 16,
                    fill: new ol.style.Fill({ color: 'white' }),
                    stroke: new ol.style.Stroke({ color: 'black', width: 2 })
                })
            })];
            if (heliport) styles.push(new ol.style.Style({
                text: new ol.style.Text({
                    text: 'H',
                    font: '700 12px Roboto, sans-serif',
                    fill: new ol.style.Fill({ color: 'black' })
                })
            }));
            this.styleCache[key] = styles;
        }
        return this.styleCache[key];
    }

    private showPopup(feature: ol.Feature, layer: ol.layer.Vector) {
        if (!this.popup || !this.popupContent) return;
        this.popupContent.textContent = (feature.get('airportName') || '') + ' (' + feature.get('code') + ')';
        const icao = feature.get('icao') as string | null;
        if (icao) {
            const link = document.createElement('a');
            const hostParts = window.location.hostname.split('.');
            const baseHost = hostParts.length > 2 ? hostParts.slice(1).join('.') : window.location.hostname;
            link.href = window.location.protocol + '//' + baseHost + '/airportinfo/' + encodeURIComponent(icao);
            link.textContent = 'Airport Info Page';
            link.target = '_blank';
            this.popupContent.appendChild(document.createElement('br'));
            this.popupContent.appendChild(link);
        }
        this.selectedLayer = layer;
        this.popup.setPosition((feature.getGeometry() as ol.geom.Point).getCoordinates());
    }

    private hidePopup() {
        if (this.popup) this.popup.setPosition(undefined);
        this.selectedLayer = null;
    }
}

window.airportsLayer = new AirportsLayer();
