class IfrWaypointsLayer {
    public addLayers() {
        const source = new ol.source.Vector();
        const navigationGroup = layers.getArray().find(layer => layer.get('name') === 'navigation') as ol.layer.Group;
        const layer = new ol.layer.Vector({
            source: source,
            // @ts-ignore
            name: 'ifr_waypoints',
            title: 'IFR Waypoints',
            type: 'overlay',
            zIndex: 98,
            visible: false,
            style: function(feature) {
                return new ol.style.Style({
                    image: new ol.style.Icon({
                        src: 'images/triangle_marker.png',
                        anchor: [0.5, 0.5],
                        anchorXUnits: 'fraction',
                        anchorYUnits: 'fraction'
                    })
                })
            }
        });
        navigationGroup.getLayers().push(layer);
        attachIfrWaypointTooltip(layer, (f: any) => f.get('text'));

        $.getJSON("/api/data/ifr-waypoints", (data: any[][]) => {
            source.addFeatures(data.map((item: any) => new ol.Feature({
                geometry: new ol.geom.Point(ol.proj.fromLonLat([item[1][1], item[1][0]])),
                text: item[0]
            })));
        });
    }
}

function attachIfrWaypointTooltip(layer: any, getText: (f: any) => string) {
    const tooltip = document.createElement('div');
    tooltip.className = 'map-feature-tooltip';
    document.body.appendChild(tooltip);
    const attach = () => {
        // @ts-ignore
        if (typeof OLMap === 'undefined' || !OLMap) {
            setTimeout(attach, 500);
            return;
        }
        // @ts-ignore
        const map: any = OLMap;
        map.on('pointermove', (evt: any) => {
            if (evt.dragging || !layer.getVisible()) {
                tooltip.style.display = 'none';
                return;
            }
            const feature = map.forEachFeatureAtPixel(evt.pixel, (f: any) => f, { layerFilter: (l: any) => l === layer, hitTolerance: 3 });
            if (feature) {
                tooltip.textContent = getText(feature);
                tooltip.style.left = (evt.originalEvent.clientX + 12) + 'px';
                tooltip.style.top = (evt.originalEvent.clientY + 12) + 'px';
                tooltip.style.display = 'block';
            } else {
                tooltip.style.display = 'none';
            }
        });
    };
    attach();
}

window.ifrWaypointsLayer = new IfrWaypointsLayer();