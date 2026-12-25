interface NavaidData {
    ident: string;
    name: string;
    type: string;
    coords: { lat: number; lng: number };
}

class NavaidsLayer {
    private static readonly types = ['VOR', 'DME', 'NDB', 'TACAN', 'NDBDME', 'VORDME', 'VORTAC'];
    private static readonly typeNames: { [key: string]: string } = {
        NDBDME: 'NDB with DME',
        VORDME: 'VOR with DME'
    };
    private static readonly imageSizeMultiplier = 0.75;

    private styleCache: { [key: string]: ol.style.Style } = {};
    private radialsLayer: ol.layer.Vector | null = null;

    public addLayers() {
        const source = new ol.source.Vector();
        const navigationGroup = layers.getArray().find(layer => layer.get('name') === 'navigation') as ol.layer.Group;
        const layer = new ol.layer.Vector({
            source: source,
            // @ts-ignore
            name: 'navaids',
            title: 'Navaids',
            type: 'overlay',
            zIndex: 98,
            visible: false,
            style: (feature) => this.getStyle(feature as ol.Feature)
        });
        navigationGroup.getLayers().push(layer);

        layer.on('change:visible', () => {
            if (!layer.getVisible()) this.clearRadials();
        });

        this.attachInteraction(layer);

        $.getJSON("/api/data/navaids", (data: NavaidData[]) => {
            source.addFeatures(data.map((item) => new ol.Feature({
                geometry: new ol.geom.Point(ol.proj.fromLonLat([item.coords.lng, item.coords.lat])),
                ident: item.ident,
                navaidName: item.name,
                type: item.type
            })));
        });
    }

    private getStyle(feature: ol.Feature): ol.style.Style {
        const type = feature.get('type') as string;
        const ident = feature.get('ident') as string;
        const key = type + '|' + ident;

        let style = this.styleCache[key];
        if (!style) {
            style = new ol.style.Style({
                image: NavaidsLayer.types.indexOf(type) >= 0 ? new ol.style.Icon({
                    src: 'images/navaidmarkers/' + type + '.png',
                    scale: NavaidsLayer.imageSizeMultiplier,
                    anchor: [0.5, 0.5],
                    anchorXUnits: 'fraction',
                    anchorYUnits: 'fraction'
                }) : undefined,
                text: new ol.style.Text({
                    text: ident,
                    font: 'normal 700 10px Roboto, sans-serif',
                    offsetY: 14,
                    fill: new ol.style.Fill({ color: 'white' }),
                    stroke: new ol.style.Stroke({ color: 'black', width: 2 })
                })
            });
            this.styleCache[key] = style;
        }
        return style;
    }

    private attachInteraction(layer: ol.layer.Vector) {
        const tooltip = document.createElement('div');
        tooltip.className = 'map-feature-tooltip';
        document.body.appendChild(tooltip);

        const findFeature = (evt: any): ol.Feature | undefined => {
            return OLMap.forEachFeatureAtPixel(evt.pixel, (f: any) => f, {
                layerFilter: (l: any) => l === layer,
                hitTolerance: 3
            }) as ol.Feature | undefined;
        };

        const attach = () => {
            // @ts-ignore
            if (typeof OLMap === 'undefined' || !OLMap) {
                setTimeout(attach, 500);
                return;
            }

            let pointerSet = false;
            const setPointer = (on: boolean) => {
                if (on === pointerSet) return;
                pointerSet = on;
                OLMap.getTargetElement().style.cursor = on ? 'pointer' : '';
            };

            OLMap.on('pointermove', (evt: any) => {
                if (evt.dragging || !layer.getVisible()) {
                    tooltip.style.display = 'none';
                    setPointer(false);
                    return;
                }
                const feature = findFeature(evt);
                setPointer(!!feature);
                if (feature) {
                    const type = feature.get('type') as string;
                    tooltip.textContent = feature.get('navaidName') + ' (' + feature.get('ident') + ') - ' + (NavaidsLayer.typeNames[type] || type);
                    tooltip.style.left = (evt.originalEvent.clientX + 12) + 'px';
                    tooltip.style.top = (evt.originalEvent.clientY + 12) + 'px';
                    tooltip.style.display = 'block';
                } else {
                    tooltip.style.display = 'none';
                }
            });

            // Show radials around the clicked navaid, clear when clicking elsewhere
            OLMap.on('singleclick', (evt: any) => {
                this.clearRadials();
                if (!layer.getVisible()) return;
                const feature = findFeature(evt);
                if (feature) {
                    this.showRadials((feature.getGeometry() as ol.geom.Point).getCoordinates());
                }
            });
        };
        attach();
    }

    private showRadials(center: [number, number]) {
        const [lon, lat] = ol.proj.toLonLat(center);
        const radialDistanceDeg = 0.1;
        const thin: [number, number][][] = [];
        const thick: [number, number][][] = [];

        for (let i = 0; i < 180; i++) {
            const rad1 = i * (Math.PI / 180);
            const rad2 = (i + 180) * (Math.PI / 180);
            const line = [
                ol.proj.fromLonLat([lon + Math.cos(rad1) * radialDistanceDeg, lat + Math.sin(rad1) * radialDistanceDeg]),
                ol.proj.fromLonLat([lon + Math.cos(rad2) * radialDistanceDeg, lat + Math.sin(rad2) * radialDistanceDeg])
            ];
            (i % 10 === 0 ? thick : thin).push(line);
        }

        const thinFeature = new ol.Feature(new ol.geom.MultiLineString(thin));
        thinFeature.setStyle(new ol.style.Style({ stroke: new ol.style.Stroke({ color: 'rgba(0,0,0,0.25)', width: 1 }) }));
        const thickFeature = new ol.Feature(new ol.geom.MultiLineString(thick));
        thickFeature.setStyle(new ol.style.Style({ stroke: new ol.style.Stroke({ color: 'rgba(0,0,0,0.25)', width: 3 }) }));

        this.radialsLayer = new ol.layer.Vector({
            source: new ol.source.Vector({ features: [thinFeature, thickFeature] }),
            zIndex: 97
        });
        OLMap.addLayer(this.radialsLayer);
    }

    private clearRadials() {
        if (this.radialsLayer) {
            OLMap.removeLayer(this.radialsLayer);
            this.radialsLayer = null;
        }
    }
}

window.navaidsLayer = new NavaidsLayer();

