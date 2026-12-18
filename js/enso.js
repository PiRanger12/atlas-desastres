// Fase de El Niño–Oscilación del Sur (ENSO) a partir del Índice Oceánico de El Niño (ONI) de NOAA CPC.
// El ONI es la anomalía de temperatura del mar en la región Niño 3.4, en medias móviles de 3 meses.
// Criterio de NOAA: hay episodio cuando el ONI se mantiene ≥ +0.5 (El Niño) o ≤ −0.5 (La Niña)
// durante al menos 5 temporadas seguidas. Datos: data/oni.json (npm run build:oni).
window.ENSO=(()=>{
const UMBRAL=0.5,MIN=5,DESDE=1950;
const num=(anio,mes)=>anio*12+mes-1;   // mes absoluto, para comparar y restar fechas

// Décimas redondeadas, simétrico respecto a 0: CPC clasifica con el ONI a un decimal (−0.46 → −0.5)
const decimas=a=>Math.sign(a)*Math.round(Math.abs(a)*10);
const clasificar=a=>{const d=decimas(a);return d>=UMBRAL*10?'nino':d<=-UMBRAL*10?'nina':'neutral'};
// Intensidad según el pico del episodio (convención usual: débil, moderado, fuerte, muy fuerte)
const intensidad=pico=>{const d=Math.abs(decimas(pico));return d>=20?'muy_fuerte':d>=15?'fuerte':d>=10?'moderado':'debil'};

// Agrupa la serie en episodios de El Niño y La Niña. Un tramo que llega al final de la serie
// con menos de 5 temporadas se marca como provisional (puede convertirse en episodio).
function episodios(serie){
  const out=[];let i=0;
  while(i<serie.length){
    const f=clasificar(serie[i].anom);let j=i;
    while(j+1<serie.length&&clasificar(serie[j+1].anom)===f)j++;
    const n=j-i+1,final=j===serie.length-1;
    if(f!=='neutral'&&(n>=MIN||final)){
      const tramo=serie.slice(i,j+1),pico=tramo.reduce((p,s)=>Math.abs(s.anom)>Math.abs(p)?s.anom:p,0);
      out.push({fase:f,ini:num(serie[i].anio,serie[i].mes),fin:num(serie[j].anio,serie[j].mes),
        pico,intensidad:intensidad(pico),provisional:n<MIN});
    }
    i=j+1;
  }
  return out;
}

// Prepara los datos de data/oni.json para consultas rápidas
function preparar(datos){
  const serie=datos.serie,ini=num(serie[0].anio,serie[0].mes);
  return {serie,ini,fin:ini+serie.length-1,episodios:episodios(serie),descargado:datos.descargado};
}
const punto=(o,n)=>n>=o.ini&&n<=o.fin?o.serie[n-o.ini]:null;
const episodioEn=(o,n)=>o.episodios.find(e=>n>=e.ini&&n<=e.fin)||null;

// Fase en un mes concreto: {punto, fase, episodio} o null si el mes queda fuera de la serie
function enMes(o,anio,mes){
  const n=num(anio,mes),p=punto(o,n);if(!p)return null;
  const e=episodioEn(o,n);
  return {punto:p,fase:e?e.fase:'neutral',episodio:e};
}
// Episodios que tocan algún mes de un año (un año puede tener El Niño y La Niña)
const enAnio=(o,anio)=>o.episodios.filter(e=>e.ini<=num(anio,12)&&e.fin>=num(anio,1));

// Tramo de la serie entre dos meses absolutos, recortado a lo disponible
function tramo(o,desde,hasta){
  const a=Math.max(desde,o.ini),b=Math.min(hasta,o.fin);
  return a>b?[]:o.serie.slice(a-o.ini,b-o.ini+1).map((s,k)=>({...s,n:a+k}));
}
const ultimo=o=>{const p=o.serie.at(-1),e=episodioEn(o,o.fin);return {punto:p,fase:e?e.fase:clasificar(p.anom),episodio:e}};

return {UMBRAL,MIN,DESDE,num,clasificar,intensidad,episodios,preparar,enMes,enAnio,tramo,ultimo};
})();
