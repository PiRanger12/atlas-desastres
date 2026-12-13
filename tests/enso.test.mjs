// Pruebas del índice ONI: script de descarga (scripts/build-oni.js), módulo js/enso.js y data/oni.json
import {test,describe} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {cargarScript,leerJSON,plano} from './helpers.mjs';

const require=createRequire(import.meta.url);
const {parsear}=require('../scripts/build-oni.js');
const {ENSO}=cargarScript('js/enso.js');

// Serie mensual a partir de una lista de anomalías, empezando en enero de `anio`
const TEMP=['DJF','JFM','FMA','MAM','AMJ','MJJ','JJA','JAS','ASO','SON','OND','NDJ'];
const serie=(anio,anoms)=>anoms.map((anom,i)=>({anio:anio+Math.floor(i/12),mes:i%12+1,temporada:TEMP[i%12],anom}));

describe('parsear (texto de NOAA CPC)',()=>{
  const txt=' SEAS  YR   TOTAL   ANOM\n  NDJ 1997  29.18   2.40\n  DJF 1998  28.93   2.21\r\n  JFM 1998  28.59   1.84\n\n';
  test('convierte cada línea con el mes central de la temporada',()=>{
    assert.deepEqual(parsear(txt),[
      {anio:1997,mes:12,temporada:'NDJ',anom:2.4},
      {anio:1998,mes:1,temporada:'DJF',anom:2.21},
      {anio:1998,mes:2,temporada:'JFM',anom:1.84}]);
  });
  test('rechaza un archivo sin datos',()=>{
    assert.throws(()=>parsear('<html>Mantenimiento</html>'),/no tiene datos/);
  });
  test('rechaza una serie con huecos',()=>{
    assert.throws(()=>parsear('DJF 1998 28.9 2.21\nFMA 1998 28.1 1.4'),/Hueco/);
  });
});

describe('ENSO.clasificar e intensidad',()=>{
  test('umbral de ±0.5 incluido',()=>{
    assert.equal(ENSO.clasificar(0.5),'nino');
    assert.equal(ENSO.clasificar(-0.5),'nina');
    assert.equal(ENSO.clasificar(0.44),'neutral');
    assert.equal(ENSO.clasificar(-0.44),'neutral');
  });
  test('redondea a un decimal como la tabla de CPC, igual para ambos signos',()=>{
    assert.equal(ENSO.clasificar(0.45),'nino');
    assert.equal(ENSO.clasificar(-0.45),'nina');
    assert.equal(ENSO.clasificar(-0.46),'nina');
    assert.equal(ENSO.intensidad(1.95),'muy_fuerte');
    assert.equal(ENSO.intensidad(-1.44),'moderado');
  });
  test('intensidad según el pico, para ambos signos',()=>{
    assert.equal(ENSO.intensidad(0.7),'debil');
    assert.equal(ENSO.intensidad(-1.2),'moderado');
    assert.equal(ENSO.intensidad(1.5),'fuerte');
    assert.equal(ENSO.intensidad(-2.0),'muy_fuerte');
  });
});

describe('ENSO.episodios',()=>{
  test('5 temporadas seguidas forman un episodio; 4 no',()=>{
    const s=serie(2000,[0,.6,.8,1.1,.9,.6,0,  -.6,-.7,-.8,-.6,0,0]);
    const e=plano(ENSO.episodios(s));
    assert.equal(e.length,1);
    assert.deepEqual(e[0],{fase:'nino',ini:ENSO.num(2000,2),fin:ENSO.num(2000,6),pico:1.1,intensidad:'moderado',provisional:false});
  });
  test('el pico de La Niña es el valor más negativo',()=>{
    const e=ENSO.episodios(serie(2010,[-.5,-1,-1.6,-1.2,-.7]));
    assert.equal(e[0].pico,-1.6);assert.equal(e[0].intensidad,'fuerte');
  });
  test('un tramo corto al final de la serie queda como provisional',()=>{
    const e=plano(ENSO.episodios(serie(2020,[0,0,.7,.9])));
    assert.equal(e.length,1);
    assert.equal(e[0].provisional,true);
  });
});

describe('ENSO.enMes, enAnio, tramo y ultimo',()=>{
  // 2000: neutral hasta abril, El Niño de mayo a septiembre; 2001: La Niña de febrero a julio
  const O=ENSO.preparar({descargado:'2001-12-31',serie:serie(2000,[0,0,0,0,.6,1,1.6,1.2,.7,.2,0,0, 0,-.6,-.9,-1,-.8,-.7,-.5,0,0,0,0,0])});
  test('fase de un mes dentro y fuera de episodio',()=>{
    assert.equal(ENSO.enMes(O,2000,7).fase,'nino');
    assert.equal(ENSO.enMes(O,2000,7).episodio.intensidad,'fuerte');
    assert.equal(ENSO.enMes(O,2000,2).fase,'neutral');
    assert.equal(ENSO.enMes(O,2000,2).episodio,null);
  });
  test('fuera de la serie devuelve null',()=>{
    assert.equal(ENSO.enMes(O,1999,12),null);
    assert.equal(ENSO.enMes(O,2002,1),null);
  });
  test('episodios que tocan un año',()=>{
    assert.deepEqual(plano(ENSO.enAnio(O,2000).map(e=>e.fase)),['nino']);
    assert.deepEqual(plano(ENSO.enAnio(O,2001).map(e=>e.fase)),['nina']);
    assert.equal(ENSO.enAnio(O,1990).length,0);
  });
  test('tramo recorta al rango disponible y numera cada mes',()=>{
    const t=ENSO.tramo(O,ENSO.num(1999,6),ENSO.num(2000,3));
    assert.deepEqual(plano(t.map(p=>p.mes)),[1,2,3]);
    assert.equal(t[0].n,ENSO.num(2000,1));
    assert.equal(ENSO.tramo(O,ENSO.num(2005,1),ENSO.num(2005,12)).length,0);
  });
  test('ultimo da el estado más reciente',()=>{
    const u=ENSO.ultimo(O);
    assert.equal(u.punto.anio,2001);assert.equal(u.punto.mes,12);assert.equal(u.fase,'neutral');
  });
});

describe('data/oni.json',()=>{
  const datos=leerJSON('data/oni.json');
  test('serie mensual continua desde DJF 1950',()=>{
    const s=datos.serie;
    assert.ok(s.length>12*70,'la serie es demasiado corta');
    assert.deepEqual([s[0].anio,s[0].mes,s[0].temporada],[1950,1,'DJF']);
    for(let i=1;i<s.length;i++)assert.equal(s[i].anio*12+s[i].mes,s[i-1].anio*12+s[i-1].mes+1,`hueco en ${s[i].temporada} ${s[i].anio}`);
    for(const p of s){assert.equal(typeof p.anom,'number');assert.ok(Math.abs(p.anom)<4,`anomalía fuera de rango en ${p.temporada} ${p.anio}`)}
  });
  test('reconoce episodios históricos conocidos',()=>{
    const O=ENSO.preparar(datos);
    const r97=ENSO.enMes(O,1997,12),r88=ENSO.enMes(O,1988,12),r15=ENSO.enMes(O,2015,12);
    assert.equal(r97.fase,'nino');assert.equal(r97.episodio.intensidad,'muy_fuerte');
    assert.equal(r15.fase,'nino');assert.equal(r15.episodio.intensidad,'muy_fuerte');
    assert.equal(r88.fase,'nina');assert.ok(['fuerte','muy_fuerte'].includes(r88.episodio.intensidad));
  });
});
