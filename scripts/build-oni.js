// Descarga el Índice Oceánico de El Niño (ONI) de NOAA CPC y lo guarda en data/oni.json
// Uso: npm run build:oni   (el servidor de CPC no permite CORS, así que la página usa la copia local)
const fs=require('fs');
const path=require('path');

const URL_ONI='https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt';
const TEMPORADAS=['DJF','JFM','FMA','MAM','AMJ','MJJ','JJA','JAS','ASO','SON','OND','NDJ'];

// Convierte el texto de CPC ("  DJF 1950  25.01  -1.32") en [{anio, mes, temporada, anom}].
// `mes` es el mes central de la temporada de tres meses (DJF → enero, NDJ → diciembre).
function parsear(txt){
  const serie=[];
  for(const linea of txt.split(/\r?\n/)){
    const m=linea.trim().match(/^([A-Z]{3})\s+(\d{4})\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)$/);
    if(!m)continue;
    const i=TEMPORADAS.indexOf(m[1]);
    if(i<0)throw new Error(`Temporada desconocida: ${m[1]}`);
    serie.push({anio:+m[2],mes:i+1,temporada:m[1],anom:+m[4]});
  }
  if(!serie.length)throw new Error('El archivo del ONI no tiene datos');
  // La serie debe ser mensual y continua
  for(let k=1;k<serie.length;k++){
    const a=serie[k-1],b=serie[k];
    if(b.anio*12+b.mes!==a.anio*12+a.mes+1)throw new Error(`Hueco en el ONI entre ${a.temporada} ${a.anio} y ${b.temporada} ${b.anio}`);
  }
  return serie;
}

async function main(){
  const r=await fetch(URL_ONI);
  if(!r.ok)throw new Error(`CPC respondió ${r.status}`);
  const serie=parsear(await r.text());
  const cab={fuente:'NOAA Climate Prediction Center',url:URL_ONI,descargado:new Date().toISOString().slice(0,10)};
  // Una temporada por línea, para que los diffs de cada actualización mensual sean legibles
  const json=JSON.stringify(cab).slice(0,-1)+',"serie":[\n'+serie.map(s=>JSON.stringify(s)).join(',\n')+'\n]}\n';
  fs.writeFileSync(path.join(__dirname,'..','data','oni.json'),json);
  const u=serie.at(-1);
  console.log(`ONI: ${serie.length} temporadas (${serie[0].temporada} ${serie[0].anio} – ${u.temporada} ${u.anio}, última ${u.anom>0?'+':''}${u.anom}) → data/oni.json`);
}

module.exports={parsear,TEMPORADAS,URL_ONI};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exit(1)});
