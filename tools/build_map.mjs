import fs from 'fs';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import * as topo from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';
const W = 2000, H = 1040;
const read = f => JSON.parse(fs.readFileSync(f));
let world = read('node_modules/world-atlas/countries-50m.json');
world = simplify(presimplify(world), quantile(presimplify(world), 0.12));
let us = read('node_modules/us-atlas/states-10m.json');
const usp = presimplify(us); us = simplify(usp, quantile(usp, 0.05));
const countries = topo.feature(world, world.objects.countries);
countries.features = countries.features.filter(f => f.properties.name !== 'Antarctica');
const proj = geoNaturalEarth1().rotate([-10, 0]).fitExtent([[10, 10], [W - 10, H - 10]], countries);
const round = s => s.replace(/(\d+\.\d)\d+/g, '$1');
const path = geoPath(proj);
const land = round(path(countries));
const borders = round(path(topo.mesh(world, world.objects.countries, (a, b) => a !== b)));
// US states by bus region
const DATA = (() => { const src = fs.readFileSync('../data.js', 'utf8').replace('const DATA =', 'module.exports ='); const m = { exports: {} }; new Function('module', src)(m); return m.exports; })();
const stateRegion = {};
const nameToAbbr = JSON.parse(fs.readFileSync('regions.json'));
const states = topo.feature(us, us.objects.states).features.map(f => {
  const ab = nameToAbbr[f.properties.name];
  return { ab: ab ? ab[0] : null, bus: ab ? ab[1] : null, van: ab ? ab[2] : null, d: round(path(f)) };
}).filter(s => s.d);
const coords = read('coords.json');
const cities = {};
for (const c of DATA.cities) {
  const ll = coords[c.id];
  if (!ll) throw new Error('missing coords ' + c.id);
  const [x, y] = proj([ll[1], ll[0]]);
  cities[c.id] = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}
const out = { w: W, h: H, land, borders, states, cities };
fs.writeFileSync('../map.js', '// World map geometry (Natural Earth via world-atlas, US states via us-atlas; public domain). Generated.\nconst MAP = ' + JSON.stringify(out) + ';\n');
console.log('map.js bytes', fs.statSync('../map.js').size, 'states', states.length, 'unmatched', states.filter(s => !s.ab).length);
