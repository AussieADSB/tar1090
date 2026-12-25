"use strict";
class IfrWaypointsLayer {
    addLayers() {
        const source = new ol.source.Vector();
        const navigationGroup = layers.getArray().find(layer => layer.get('name') === 'navigation');
        const layer = new ol.layer.Vector({
            source: source,
            // @ts-ignore
            name: 'ifr_waypoints',
            title: 'IFR Waypoints',
            type: 'overlay',
            zIndex: 98,
            visible: false,
            style: function (feature) {
                return new ol.style.Style({
                    image: new ol.style.Icon({
                        src: 'images/triangle_marker.png',
                        anchor: [0.5, 0.5],
                        anchorXUnits: 'fraction',
                        anchorYUnits: 'fraction'
                    })
                });
            }
        });
        navigationGroup.getLayers().push(layer);
        attachIfrWaypointTooltip(layer, (f) => f.get('text'));
        $.getJSON("/api/data/ifr-waypoints", (data) => {
            source.addFeatures(data.map((item) => new ol.Feature({
                geometry: new ol.geom.Point(ol.proj.fromLonLat([item[1][1], item[1][0]])),
                text: item[0]
            })));
        });
    }
}
function attachIfrWaypointTooltip(layer, getText) {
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
        const map = OLMap;
        map.on('pointermove', (evt) => {
            if (evt.dragging || !layer.getVisible()) {
                tooltip.style.display = 'none';
                return;
            }
            const feature = map.forEachFeatureAtPixel(evt.pixel, (f) => f, { layerFilter: (l) => l === layer, hitTolerance: 3 });
            if (feature) {
                tooltip.textContent = getText(feature);
                tooltip.style.left = (evt.originalEvent.clientX + 12) + 'px';
                tooltip.style.top = (evt.originalEvent.clientY + 12) + 'px';
                tooltip.style.display = 'block';
            }
            else {
                tooltip.style.display = 'none';
            }
        });
    };
    attach();
}
window.ifrWaypointsLayer = new IfrWaypointsLayer();
