/* Mis libros: crear, editar, ilustrar, guardar, recuperar y exportar */
const DB=new Promise((ok,no)=>{const r=indexedDB.open('edk',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const idb=(modo,fn)=>DB.then(d=>new Promise((ok,no)=>{const t=d.transaction('kv',modo),q=fn(t.objectStore('kv'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)}));
const get=k=>idb('readonly',s=>s.get(k)),put=(k,v)=>idb('readwrite',s=>s.put(v,k)),quitar=k=>idb('readwrite',s=>s.delete(k)),llaves=()=>idb('readonly',s=>s.getAllKeys());

/* Medidas en pulgadas. Lomo y márgenes según la ayuda de KDP */
const FORMATOS={'8.5x11':[8.5,11,'2048x2560'],'8x10':[8,10,'2048x2560'],'8.5x8.5':[8.5,8.5,'2048x2048'],'6x9':[6,9,'1664x2496']};
const PAPELES={blanco:['Blanco',.002252],crema:['Crema',.0025]};
const ESTILOS=['líneas gruesas y formas grandes','caricatura con detalle medio','kawaii, redondeado y tierno'];
const hoy=()=>new Date().toISOString(), corto=()=>crypto.randomUUID().slice(0,8);
const fmt=b=>FORMATOS[b.formato]||FORMATOS['8.5x11'];
const nPag=b=>2+b.paginas.length*2;
function normal(b){ // libros creados con la versión anterior
 b.formato??='8.5x11';b.papel??='blanco';b.creado??=hoy();b.actualizado??=b.creado;b.portadaImg??='portada';
 b.paginas.forEach((p,i)=>p.img??=String(i));return b;
}
async function todos(){return (await Promise.all((await llaves()).filter(k=>k.startsWith('libro:')).map(get))).map(normal).sort((a,b)=>b.actualizado.localeCompare(a.actualizado))}
const leer=async id=>{const b=await get('libro:'+id);return b&&normal(b)};

/* ---------- Nube ---------- */
const uid=()=>JSON.parse(atob(S.ses.access.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub;
async function nube(ruta,opt={}){
 const t=await token();
 return fetch(c().url+ruta,{...opt,cache:'no-store',headers:{apikey:c().key,Authorization:'Bearer '+t,...opt.headers}});
}
async function subirFila(b){
 try{const r=await nube('/rest/v1/libros?on_conflict=id',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'},body:JSON.stringify({id:b.id,titulo:b.titulo,datos:b})});return r.ok}catch(e){return false}
}
async function subirImg(b,n,blob){
 try{const r=await nube(`/storage/v1/object/libros/${uid()}/${b.id}/${n}.jpg`,{method:'POST',headers:{'Content-Type':'image/jpeg','x-upsert':'true'},body:blob});return r.ok}catch(e){return false}
}
async function guardar(b){
 b.actualizado=hoy();await put('libro:'+b.id,b);
 const ok=await subirFila(b);
 if(ok)await quitar('pend:'+b.id);else await put('pend:'+b.id,1);
 return ok;
}
async function guardarImg(b,n,blob){
 await put(`img:${b.id}/${n}`,blob);
 const ok=await subirImg(b,n,blob);if(!ok)await put(`pimg:${b.id}/${n}`,1);return ok;
}
async function leerImg(b,n){
 let x=await get(`img:${b.id}/${n}`);if(x)return x;
 try{const r=await nube(`/storage/v1/object/authenticated/libros/${uid()}/${b.id}/${n}.jpg`);if(r.ok){x=await r.blob();if(!x.type.startsWith('image/'))return null;await put(`img:${b.id}/${n}`,x);return x}}catch(e){}
 return null;
}
async function sincronizar(){
 for(const k of await llaves()){
  if(k.startsWith('pimg:')){const [id,n]=k.slice(5).split('/');const x=await get('img:'+k.slice(5));if(x&&await subirImg({id},n,x))await quitar(k)}
  if(k.startsWith('pend:')){const b=await leer(k.slice(5));if(b&&await subirFila(b))await quitar(k)}
 }
 const r=await nube('/rest/v1/libros?select=datos');if(!r.ok)throw new Error('No pude leer la nube (código '+r.status+').');
 const f=await r.json();
 for(const {datos:x} of f){const l=await get('libro:'+x.id);if(!l||(x.actualizado||'')>(l.actualizado||''))await put('libro:'+x.id,x)}
 return f.length;
}
async function nombresImg(b){ // actuales, reemplazados y los que queden en el teléfono
 const locales=(await llaves()).filter(k=>String(k).startsWith(`img:${b.id}/`)).map(k=>k.split('/')[1]);
 return[...new Set([b.portadaImg,b.ref?.img,b.portadaAnt,...b.paginas.flatMap(p=>[p.img,p.ant]),...Object.keys(b.imagenes||{}),...locales])].filter(Boolean);
}
async function borrar(b){
 const imgs=await nombresImg(b);
 const r=await nube('/rest/v1/libros?id=eq.'+b.id,{method:'DELETE'});
 if(!r.ok)throw new Error('No pude borrarlo de la nube. No se borró nada.');
 await nube('/storage/v1/object/libros',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:imgs.map(n=>`${uid()}/${b.id}/${n}.jpg`)})}).catch(()=>{});
 for(const k of await llaves())if(String(k).includes(b.id))await quitar(k);
}

/* ---------- IA ---------- */
let saldo=null;
async function funcion(cuerpo){
 needSb();const t=await token();
 const{r,d}=await req(c().url+'/functions/v1/editorial-ia',{method:'POST',headers:{apikey:c().key,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({...cuerpo,op:crypto.randomUUID()})});
 if(d?.saldo!=null)saldo=d.saldo;
 if(r.ok&&d&&!d.error)return d;
 if(d?.error==='tipo_desconocido')throw new Error('La función de Supabase es la versión vieja. Ve a Perfil → Configuración de servicios → Actualizar Supabase.');
 if(d?.error==='sin_creditos')throw new Error('No te quedan créditos suficientes. Saldo: '+d.saldo+'.');
 if(r.status===404)throw new Error('No encuentro la función editorial-ia en Supabase.');
 throw new Error(d?.detalle||d?.error||d?.message||'La función falló (código '+r.status+').');
}
async function verSaldo(){
 try{const r=await nube('/rest/v1/credit_balances?select=saldo');if(!r.ok)return null;const f=await r.json();return f[0]?.saldo??100}catch(e){return null}
}
const lim=()=>S.lim??40, usados=()=>S.usados??0;
async function exigirNueva(){
 let d;try{d=await funcion({tipo:'version'})}catch(e){throw e}
 if(!(d.version>=6))throw new Error('La función de Supabase es la versión vieja. Ve a Perfil → Configuración de servicios → Actualizar Supabase.');
}
const paraIA=async blob=>{ // copia pequeña: basta como referencia y no excede el límite de la función
 const i=await createImageBitmap(blob),e=Math.min(1,1024/Math.max(i.width,i.height));
 const[k,x]=lienzo(i.width*e,i.height*e);x.drawImage(i,0,0,k.width,k.height);i.close();
 const t=k.toDataURL('image/jpeg',.85).split(',')[1];k.width=k.height=0;return t;
};
const deB64=async t=>(await fetch('data:image/jpeg;base64,'+t)).blob();
function limite(){if(usados()>=lim())throw new Error('Llegaste a tu límite de dibujos. Súbelo en Perfil si quieres continuar.')}
async function dibujar(b,p,instrucciones=''){ // p = página, o null para la portada
 limite();
 const extra={};
 if(instrucciones){
  const x=await leerImg(b,p?p.img:b.portadaImg);if(!x)throw new Error('Primero hace falta un dibujo que editar.');
  extra.base=await paraIA(x);extra.instrucciones=instrucciones;
 }
 if(b.ref?.ok){const x=await leerImg(b,b.ref.img);if(!x)throw new Error('No pude abrir la referencia de personajes. Revisa tu conexión.');extra.ref=await paraIA(x)}
 if(extra.base||extra.ref)await exigirNueva();
 const d=await funcion({tipo:'dibujo',portada:!p,personaje:b.personaje,escena:p?p.escena:b.escena_portada,estilo:b.estilo,edad:b.edad,tamano:fmt(b)[2],libro:b.id,...extra});
 S.usados=usados()+1;save();
 const n=corto(); // nombre nuevo: la versión anterior se conserva
 const ok=await guardarImg(b,n,await deB64(d.imagen));
 (b.imagenes??={})[n]={fecha:hoy(),modelo:d.modelo||'',descripcion:instrucciones||(p?p.escena:b.escena_portada),pagina:p?b.paginas.indexOf(p)+1:'portada',referencia:!!d.con_referencia};
 if(p){if(b.imagenes[p.img]||await get(`img:${b.id}/${p.img}`))p.ant=p.img;p.img=n;p.aprobado=p.rechazado=false}
 else{if(b.imagenes[b.portadaImg]||await get(`img:${b.id}/${b.portadaImg}`))b.portadaAnt=b.portadaImg;b.portadaImg=n;b.portadaOk=false}
 cambiado(b);return await guardar(b)&&ok;
}
async function hojaPersonajes(b){
 limite();await exigirNueva();
 const d=await funcion({tipo:'personaje',personaje:b.personaje,estilo:b.estilo,edad:b.edad,libro:b.id});
 S.usados=usados()+1;save();
 const n=corto(),ok=await guardarImg(b,n,await deB64(d.imagen));
 (b.imagenes??={})[n]={fecha:hoy(),modelo:d.modelo||'',pagina:'personajes'};
 b.ref={img:n,ok:false};return await guardar(b)&&ok;
}
const cambiado=b=>{delete b.pdf;delete b.listo;delete b.val;delete archivos[b.id];quitar(`pdf:${b.id}/interior.pdf`);quitar(`pdf:${b.id}/portada.pdf`)};
function compartir(blob,n){const f=new File([blob],n,{type:blob.type});
 if(navigator.canShare?.({files:[f]}))navigator.share({files:[f]}).catch(()=>{});else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=n;a.click()}}

/* ---------- Pantallas ---------- */
let ocupado=false,aviso='',archivos={},urls=[],cola=Promise.resolve(),sincronizado=false;
function estado(b,hay){
 if(b.listo)return'Preparado para publicar';
 if(b.pdf?.interior&&b.pdf?.portada)return'PDF generado';
 if(!b.paginas.length)return'Borrador';
 const ok=b.paginas.filter(p=>p.aprobado).length;
 if(ok===b.paginas.length&&hay(b.portadaImg))return'Aprobado';
 return b.paginas.every(p=>hay(p.img))&&hay(b.portadaImg)?'Revisión':'Ilustraciones pendientes';
}
const op=(v,t,s)=>`<option value="${esc(v)}" ${v===s?'selected':''}>${esc(t)}</option>`;
const sel=(id,l,o,at='')=>`<label>${l}<select id="${id}" ${at}>${o}</select></label>`;
const campo=(k,l,val,filas=2,at='')=>`<label>${l}<textarea data-e="${k}" ${at} rows="${filas}" spellcheck="true">${esc(val)}</textarea></label>`;

let pest='libro',detener=false;
const PEST=[['libro','Libro'],['contenido','Texto'],['personajes','Personajes'],['dibujos','Dibujos'],['diseno','Diseño'],['pdf','PDF']];
async function pantalla(v){
 const app=$('#app');
 if(!S.ses){app.innerHTML=`<div class="card"><h2>Primero entra con tu usuario</h2><a class="b" href="#texto">Entrar</a></div>`;return}
 const b=await leer(v.split('/')[1]);
 if(view()!==v)return;
 if(!b){app.innerHTML='<a class="b s" href="#libros">← Biblioteca</a><p>No encontré ese libro.</p>';return}
 const imgs=await Promise.all([b.portadaImg,...b.paginas.map(p=>p.img)].map(n=>leerImg(b,n)));
 if(view()!==v)return;
 urls.forEach(URL.revokeObjectURL);urls=[];
 const pic=x=>{if(!x)return'';const u=URL.createObjectURL(x);urls.push(u);return `<img class="test" alt="Dibujo" src="${u}">`};
 const listo=b.paginas.every(p=>p.aprobado)&&imgs[0]&&b.paginas.every((_,i)=>imgs[i+1]);
 const a=archivos[b.id];
 const chips=`<div class="chips">${b.paginas.map((_,i)=>`<button class="s" data-l="pagina" data-n="${i}" aria-label="Ir a la página ${i+1}">${i+1}</button>`).join('')}</div>`;
 const meta=m=>{const x=b.imagenes?.[m];return x?`<p class="m">${new Date(x.fecha).toLocaleDateString(LOC)}${x.modelo?' · '+esc(x.modelo):''}</p>`:''};
 const acciones=(img,n)=>{const p=n==='portada'?null:b.paginas[n],ant=p?p.ant:b.portadaAnt;return`<button class="s" data-l="dibujar" data-n="${n}">${img?'Repetir (5 créditos)':'Dibujar'}</button>${img?`<details><summary>Editar con instrucciones</summary><textarea id="ed${n}" rows="2" maxlength="400" placeholder="Añade una luna grande"></textarea><button class="s" data-l="editar" data-n="${n}">Aplicar cambio (5 créditos)</button></details>
  <div class="fila">${p?`<button class="s" data-l="rechazar" data-n="${n}">${p.rechazado?'❌ Rechazada':'Rechazar'}</button>`:''}<button class="s" data-l="descargar" data-n="${n}">Descargar</button>${ant?`<button class="s" data-l="restaurar" data-n="${n}">Volver al anterior</button>`:''}</div>`:''}`};
 const fotoRef=b.ref?await leerImg(b,b.ref.img):null;
 const vistas={
  libro:()=>vistaLibro(b,imgs,pic),
  personajes:()=>`<div class="card"><h2>Referencia de personajes</h2><p class="m">Con una referencia aprobada, cada dibujo nuevo se hace a partir de ella. Ayuda a que no cambien, pero revísalo siempre.</p>${campo('personaje','Apariencia, ropa, colores y proporciones (mejor en inglés)',b.personaje,6)}${pic(fotoRef)}
   <button ${fotoRef?'class="s"':''} data-l="hoja">${fotoRef?'Crear otra referencia':'Crear referencia visual'} (5 créditos)</button>${fotoRef?`<button data-l="okhoja">${b.ref.ok?'✅ Referencia aprobada':'Aprobar referencia'}</button>`:''}</div>`,
  contenido:()=>`${chips}<div class="card">${campo('titulo','Título',b.titulo)}${campo('subtitulo','Subtítulo',b.subtitulo)}${campo('descripcion','Descripción',b.descripcion,5)}${campo('claves','Palabras clave (una por línea)',(b.claves||[]).join('\n'),5)}${campo('categorias','Categorías (una por línea)',(b.categorias||[]).join('\n'),3)}</div>
   ${b.paginas.map((p,i)=>`<div class="card" id="pg${i}"><h2>Página ${i+1}</h2>${Object.entries(p.texto).map(([k,t])=>campo('texto',esc(k),t,3,`data-i="${i}" data-k="${esc(k)}"`)).join('')}${campo('escena','Qué se dibuja',p.escena,2,`data-i="${i}"`)}
   <div class="fila"><button class="s" data-l="subir" data-n="${i}">▲ Subir</button><button class="s" data-l="bajarp" data-n="${i}">▼ Bajar</button><button class="s" data-l="quitarp" data-n="${i}">Quitar</button></div></div>`).join('')}
   <button class="s" data-l="anadir">Añadir página</button><button data-l="revisado">${b.revisado?'✅ Texto revisado':'Marcar texto como revisado'}</button>`,
  dibujos:()=>`${chips}<div class="card"><button data-l="faltan">Dibujar las que faltan (5 créditos cada una)</button><button class="s" data-l="detener">Detener después del actual</button></div>
   <div class="card"><h2>Portada</h2>${pic(imgs[0])}${meta(b.portadaImg)}${campo('escena_portada','Qué se ve',b.escena_portada,3)}${acciones(imgs[0],'portada')}${imgs[0]?`<button data-l="okportada">${b.portadaOk?'✅ Portada aprobada':'Aprobar portada'}</button>`:''}</div>
   ${b.paginas.map((p,i)=>`<div class="card ${p.aprobado?'done':''}" id="pg${i}"><h2>Página ${i+1}</h2><p class="m" data-nt>${esc(Object.values(p.texto)[0]||'')}</p>${pic(imgs[i+1])}${meta(p.img)}${acciones(imgs[i+1],i)}
   ${imgs[i+1]?`<button data-l="aprobar" data-n="${i}">${p.aprobado?'✅ Aprobada':'Aprobar'}</button><label class="m">Mover este dibujo a<select data-e="reasignar" data-i="${i}"><option value="">Elegir página…</option>${b.paginas.map((_,j)=>j===i?'':`<option value="${j}">Página ${j+1} (se intercambian)</option>`).join('')}</select></label>`:''}</div>`).join('')}`,
  diseno:()=>`<div class="card">${sel('formato','Tamaño (pulgadas)',Object.keys(FORMATOS).map(f=>op(f,f.replace('x',' × '),b.formato)).join(''),'data-e="formato"')}${sel('papel','Papel (interior blanco y negro)',Object.entries(PAPELES).map(([k,[n]])=>op(k,n,b.papel)).join(''),'data-e="papel"')}
   ${sel('estiloL','Estilo de los próximos dibujos',ESTILOS.map(e=>op(e,e,b.estilo)).join(''),'data-e="estilo"')}
   <p class="m">${nPag(b)} páginas · lomo ${(nPag(b)*PAPELES[b.papel][1]).toFixed(3)} in · sin sangrado interior</p></div>
   <div class="card"><h2>Detector de genérico</h2><p>Originalidad: <b>${esc(b.originalidad?.nota??'?')}/10</b></p><p>${esc([].concat(b.originalidad?.observaciones||[]).join(' · '))}</p><p class="m">Opinión de la IA, no una garantía.</p></div>`,
  pdf:()=>`<div class="card">${listo?`<label>Nombre de autor<input id="autor" value="${esc(S.autor||'')}"></label><button data-l="crearpdf">Crear y revisar los 2 PDF</button>
   ${a?`${a.errores.map(e=>`<p class="no">❌ ${esc(e)}</p>`).join('')}${a.avisos.map(e=>`<p>⚠️ ${esc(e)}</p>`).join('')}<div style="display:flex;gap:6px;overflow-x:auto">${a.vista.map(u=>`<img alt="Vista previa" src="${u}" style="height:200px;border:1px solid var(--linea)">`).join('')}</div>
   ${a.errores.length?'<p class="no">No está listo para imprimir. Corrige lo marcado.</p>':`<p class="ok">${a.avisos.length?'Validado con advertencias':'✅ Validado'}</p><button data-l="bajar" data-n="interior.pdf">Guardar interior</button><button data-l="bajar" data-n="portada.pdf">Guardar portada</button>`}`:''}
   ${b.pdf?`<button class="s" data-l="listo">${b.listo?'✅ Preparado para publicar':'Ya revisé en KDP: marcar preparado'}</button>`:''}`:'<p>Dibuja la portada y aprueba todas las páginas.</p>'}</div>
   <div class="card"><h2>Datos para KDP</h2>${['Título','Subtítulo','Descripción','Palabras clave'].map((n,i)=>`<button class="s" data-l="copiar" data-n="${i}">Copiar ${n.toLowerCase()}</button>`).join('')}<a class="b" target="_blank" rel="noopener" href="https://kdp.amazon.com/bookshelf">Abrir KDP</a><p class="m">Declara que el texto y las imágenes se generaron con IA.</p></div>`
 };
 app.innerHTML=`<a href="#libros" class="m">← Biblioteca</a><h1 data-nt>${esc(b.titulo)}</h1>${linea(b,imgs)}<p role="status" class="ok">${esc(aviso)}</p>
 <div class="pest" role="tablist">${PEST.map(([k,t])=>`<button role="tab" aria-selected="${k===pest}" data-l="pest" data-n="${k}">${t}</button>`).join('')}</div>${vistas[pest]()}`;
 aviso='';
}

/* ---------- PDF ---------- */
function lienzo(w,h){const k=document.createElement('canvas');k.width=Math.round(w);k.height=Math.round(h);const x=k.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,k.width,k.height);x.fillStyle='#000';x.textAlign='center';x.textBaseline='top';return[k,x]}
const jpg=k=>new Promise((ok,no)=>k.toBlob(b=>b?ok(b):no(new Error('El iPhone se quedó sin memoria. Cierra otras apps.')),'image/jpeg',.92));
const mini=k=>{const[m,x]=lienzo(k.width*340/k.height,340);x.drawImage(k,0,0,m.width,m.height);return m.toDataURL('image/jpeg',.7)};
function lineas(x,t,max){
 const L=[];
 for(const parrafo of String(t||'').split('\n')){L.push('');
  for(const p of (/\s/.test(parrafo)?parrafo.split(/(\s+)/):[...parrafo])){if(x.measureText(L[L.length-1]+p).width>max&&L[L.length-1].trim())L.push(p.trimStart());else L[L.length-1]+=p}}
 return L;
}
function escribir(x,t,cx,y,max,px,peso='',problemas){
 x.font=`${peso} ${px}px -apple-system,system-ui,sans-serif`;x.direction=/[\u0590-\u08FF]/.test(t)?'rtl':'ltr';
 for(const l of lineas(x,t,max)){if(x.measureText(l).width>max+2)problemas?.push('Hay una palabra demasiado larga: “'+l.slice(0,30)+'”.');x.fillText(l,cx,y);y+=px*1.3}
 return y;
}
function medirTinta(k){const[m,x]=lienzo(100,100);x.drawImage(k,0,0,100,100);const p=x.getImageData(0,0,100,100).data;let n=0;for(let i=0;i<p.length;i+=4)if(p[i]<200)n++;return n/10000}
async function blancoNegro(blob){
 const i=await createImageBitmap(blob);const[k,x]=lienzo(i.width,i.height);x.drawImage(i,0,0);
 const d=x.getImageData(0,0,k.width,k.height),p=d.data;
 for(let j=0;j<p.length;j+=4){let g=.3*p[j]+.59*p[j+1]+.11*p[j+2];g=g>200?255:g<90?0:g;p[j]=p[j+1]=p[j+2]=g}
 x.putImageData(d,0,0);i.close();return k;
}
const soltar=(...ks)=>ks.forEach(k=>k.width=k.height=0); // el iPhone limita la memoria de lienzos
async function pdf(paginas){
 const partes=[],pos=[];let largo=0;const enc=new TextEncoder();
 const w=s=>{const u=typeof s==='string'?enc.encode(s):s;partes.push(u);largo+=u.size??u.length};
 const obj=(n,dic,flujo)=>{pos[n]=largo;w(`${n} 0 obj\n${dic}\n`);if(flujo!==undefined){w('stream\n');w(flujo);w('\nendstream\n')}w('endobj\n')};
 w('%PDF-1.4\n');let n=3;const hijos=[];
 for(const p of paginas){
  const pid=n++,cid=n++,imgs=(p.imgs||[]).map(m=>({...m,id:n++}));hijos.push(pid+' 0 R');
  const cont=imgs.map((m,i)=>`q ${m.w} 0 0 ${m.h} ${m.x} ${m.y} cm /I${i} Do Q`).join('\n');
  obj(pid,`<</Type/Page/Parent 2 0 R/MediaBox [0 0 ${p.w} ${p.h}]/Resources<</XObject<<${imgs.map((m,i)=>`/I${i} ${m.id} 0 R`).join('')}>>>>/Contents ${cid} 0 R>>`);
  obj(cid,`<</Length ${cont.length}>>`,cont);
  for(const m of imgs)obj(m.id,`<</Type/XObject/Subtype/Image/Width ${m.px}/Height ${m.py}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${m.img.size}>>`,m.img);
 }
 obj(1,'<</Type/Catalog/Pages 2 0 R>>');obj(2,`<</Type/Pages/Count ${hijos.length}/Kids[${hijos.join(' ')}]>>`);
 const x=largo;w(`xref\n0 ${n}\n0000000000 65535 f \n`);for(let i=1;i<n;i++)w(String(pos[i]).padStart(10,'0')+' 00000 n \n');
 w(`trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
 return new Blob(partes,{type:'application/pdf'});
}
async function revisar(blob,paginas,W,H,imagenes){
 const t=new TextDecoder('latin1').decode(await blob.arrayBuffer()),e=[];
 if(!t.startsWith('%PDF-')||!t.endsWith('%%EOF'))e.push('El PDF está incompleto.');
 if((t.match(/\/Type\/Page\//g)||[]).length!==paginas)e.push('El número de páginas no coincide.');
 if((t.match(/\/MediaBox \[0 0 [\d.]+ [\d.]+\]/g)||[]).some(m=>m!==`/MediaBox [0 0 ${W} ${H}]`))e.push('Las dimensiones no coinciden.');
 if((t.match(/\/Subtype\/Image/g)||[]).length!==imagenes)e.push('Faltan imágenes en el PDF.');
 return e;
}
function dpi(img,anchoIn,altoIn,nombre,avisos){
 const d=Math.round(1/Math.min(anchoIn/img.width,altoIn/img.height));
 if(d<300)avisos.push(`${nombre}: ${d} ppp (KDP recomienda 300). Revisa la copia de prueba.`);
}
async function interior(b,r){
 const[wi,hi]=fmt(b),W=wi*300,H=hi*300,pw=wi*72,ph=hi*72,M=150,ancho=W-2*M,px=Math.max(55,Math.round(75*wi/8.5));
 const hoja=async k=>({w:pw,h:ph,imgs:[{img:await jpg(k),px:k.width,py:k.height,x:0,y:0,w:pw,h:ph}]}),vacia={w:pw,h:ph};
 const[k,x]=lienzo(W,H);let y=escribir(x,b.titulo,W/2,H*.3,ancho,px*1.7,'bold',r.errores);y=escribir(x,b.subtitulo,W/2,y+40,ancho,px,'',r.errores);escribir(x,S.autor||'',W/2,y+100,ancho,px,'',r.errores);
 const out=[await hoja(k),vacia];r.vista.push(mini(k));soltar(k);
 for(let i=0;i<b.paginas.length;i++){
  const p=b.paginas[i],img=await leerImg(b,p.img);if(!img){r.errores.push('Falta el dibujo de la página '+(i+1)+'.');continue}
  const[k,x]=lienzo(W,H);let y=M;
  for(const t of Object.values(p.texto))y=escribir(x,t,W/2,y,ancho,px,'',r.errores)+25;
  if(y>H*.38){r.errores.push('El texto de la página '+(i+1)+' es demasiado largo.');soltar(k);continue}
  const bn=await blancoNegro(img);if(medirTinta(bn)<.002)r.errores.push('El dibujo de la página '+(i+1)+' está casi en blanco.');
  const alto=H-M-y-30,e=Math.min(ancho/bn.width,alto/bn.height);x.drawImage(bn,(W-bn.width*e)/2,y+30+(alto-bn.height*e)/2,bn.width*e,bn.height*e);
  if(!i)dpi(bn,bn.width*e/300,bn.height*e/300,'Dibujos interiores',r.avisos);
  out.push(await hoja(k),vacia);r.vista.push(mini(k));soltar(k,bn);
 }
 if(out.length<24)r.errores.push('KDP necesita al menos 24 páginas: usa 11 dibujos o más.');
 const f=await pdf(out);r.errores.push(...await revisar(f,nPag(b),pw,ph,out.filter(p=>p.imgs).length));return f;
}
async function tapa(b,r){
 const[wi,hi]=fmt(b),lomo=nPag(b)*PAPELES[b.papel][1],anchoIn=2*wi+lomo+.25,altoIn=hi+.25,H=altoIn*300;
 const blob=await leerImg(b,b.portadaImg);if(!blob){r.errores.push('Falta la portada.');return null}
 const img=await createImageBitmap(blob);
 // Dos lienzos: uno solo supera el máximo que permite el iPhone
 const[frente,x]=lienzo((wi+.125)*300,H),[atras,y]=lienzo((wi+.125+lomo)*300,H);
 const e=Math.max(frente.width/img.width,frente.height/img.height);x.drawImage(img,(frente.width-img.width*e)/2,(frente.height-img.height*e)/2,img.width*e,img.height*e);
 dpi(img,img.width*e/300,img.height*e/300,'Portada',r.avisos);
 const seguro=.375*300,max=frente.width-2*seguro,cx=(frente.width-37)/2,t=Math.round(170*wi/8.5);
 x.font=`bold ${t}px sans-serif`;const alto=lineas(x,b.titulo,max-60).length*t*1.3+60;
 x.fillStyle='rgba(255,255,255,.92)';x.fillRect(cx-max/2,seguro,max,alto);x.fillStyle='#000';escribir(x,b.titulo,cx,seguro+30,max-60,t,'bold',r.errores);
 if(S.autor){x.fillStyle='rgba(255,255,255,.92)';x.fillRect(cx-max/3,H-seguro-150,max*2/3,150);x.fillStyle='#000';escribir(x,S.autor,cx,H-seguro-120,max*2/3-40,70,'',r.errores)}
 const fin=escribir(y,b.descripcion,(wi+.125)*150,450,wi*300-450,Math.round(65*wi/8.5),'',r.errores);
 if(fin>H-(.125+.25+1.2)*300)r.errores.push('La descripción invade el espacio del código de barras. Acórtala.');
 const W=+(anchoIn*72).toFixed(2),h=+(altoIn*72).toFixed(2),wa=+((wi+.125+lomo)*72).toFixed(2),wf=+(W-wa).toFixed(2);
 const[todo,z]=lienzo(anchoIn*40,altoIn*40);z.drawImage(atras,0,0,todo.width*wa/W,todo.height);z.drawImage(frente,todo.width*wa/W,0,todo.width*wf/W,todo.height);r.vista.unshift(todo.toDataURL('image/jpeg',.8));
 const f=await pdf([{w:W,h,imgs:[{img:await jpg(atras),px:atras.width,py:atras.height,x:0,y:0,w:wa,h},{img:await jpg(frente),px:frente.width,py:frente.height,x:wa,y:0,w:wf,h}]}]);
 img.close();soltar(atras,frente,todo);r.errores.push(...await revisar(f,1,W,h,2));return f;
}

/* ---------- Acciones ---------- */
document.addEventListener('change',e=>{
 const el=e.target,v=view();
 if(el.id==='lim'){S.lim=Math.max(0,+el.value||0);save();return}
 if(el.id==='autor'){const a=el.value.trim();if(a===(S.autor||''))return;S.autor=a;save();
  cola=cola.then(async()=>{for(const b of await todos()){delete archivos[b.id];if(b.pdf){cambiado(b);await guardar(b)}}}).catch(()=>{});return}
 const k=el.dataset.e;if(!k||!v.startsWith('libro/'))return;
 const{i,k:idioma}=el.dataset,val=el.value;
 const estadoG=t=>{const s=$('[role=status]');if(s)s.textContent=t};estadoG('Guardando…');
 cola=cola.then(async()=>{ // en cola para no pisar cambios
  const b=await leer(v.split('/')[1]);if(!b)return;
  if(k==='reasignar'){if(val==='')return;const A=b.paginas[i],B=b.paginas[val];[A.img,B.img]=[B.img,A.img];A.aprobado=B.aprobado=false}
  else if(k==='texto'){b.paginas[i].texto[idioma]=val;b.paginas[i].aprobado=false;b.revisado=false}
  else if(k==='escena')b.paginas[i].escena=val;
  else if(k==='claves'||k==='categorias')b[k]=val.split('\n').map(s=>s.trim()).filter(Boolean);
  else b[k]=val;
  cambiado(b);const ok=await guardar(b);
  estadoG(ok?'Guardado ✓':'Guardado solo en este teléfono.');
  if(['formato','papel','reasignar'].includes(k)||pest==='libro')await render();
 }).catch(err=>estadoG('Error al guardar.')||show(`<h2>No se guardó</h2><p>${esc(err.message)}</p>`));
});
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-l]');if(!el)return;const{l,n}=el.dataset,v=view(),id=el.dataset.id||v.split('/')[1];
 if(l==='copiarfn'||l==='copiarsql'){copy(l==='copiarfn'?'fn':'sql',el);return}
 if(l==='bajar'){compartir(archivos[id][n],n);return}
 if(l==='pest'){pest=n;await cola;render();return}
 if(l==='pagina'){document.getElementById('pg'+n)?.scrollIntoView({behavior:'smooth',block:'center'});return}
 if(l==='detener'){detener=true;el.textContent='Se detendrá al terminar este';return}
 if(l==='descargar'){const b=await leer(id),x=await leerImg(b,n==='portada'?b.portadaImg:b.paginas[+n].img);if(x)compartir(x,'dibujo-'+n+'.jpg');return}
 if(ocupado)return show('<p>Espera a que termine lo que está haciendo.</p>');
 ocupado=true;el.disabled=true;const antes=el.textContent;
 let nubeOk=true,repintar=true;
 try{
  await cola;const b=id?await leer(id):null;
  if(l==='copiar'){repintar=false;await navigator.clipboard.writeText([b.titulo,b.subtitulo,b.descripcion,(b.claves||[]).join('\n')][+n]||'');el.textContent='✅ Copiado';ocupado=false;el.disabled=false;return}
  el.textContent='⏳ Trabajando…';
  if(l==='crear'){
   let idea=$('#idea').value.trim();if(!idea)throw new Error('Escribe la idea del libro.');
   const pers=$('#pers').value.trim();if(pers)idea+='. Personajes: '+pers;
   const datos={idea,idiomas:$('#idiomas').value,edad:$('#edad').value,num:Math.min(40,Math.max(11,+$('#num').value||12)),juegos:$('#juegos').checked,estilo:$('#estilo').value,formato:$('#formato').value};
   const d=await funcion({tipo:'plan',...datos});
   const nuevo=normal({...d.plan,...datos,id:crypto.randomUUID()});
   nubeOk=await guardar(nuevo);location.hash='libro/'+nuevo.id;
  }
  if(l==='recuperar')aviso=await sincronizar()+' libro(s) en la nube.';
  if(l==='duplicar'){
   const d={...structuredClone(b),id:crypto.randomUUID(),titulo:b.titulo+' (copia)',creado:hoy()};delete d.pdf;delete d.listo;delete d.portadaAnt;d.paginas.forEach(p=>delete p.ant);
   for(const m of [d.portadaImg,d.ref?.img,...d.paginas.map(p=>p.img)].filter(Boolean)){const x=await leerImg(b,m);if(x)nubeOk=await guardarImg(d,m,x)&&nubeOk}
   nubeOk=await guardar(d)&&nubeOk;aviso='Copia creada.';
  }
  if(l==='borrar'&&confirm(`¿Eliminar “${b.titulo}” para siempre?`)){await borrar(b);aviso='Libro eliminado.'}
  if(l==='dibujar'){const p=n==='portada'?null:b.paginas[+n];
   if(!(p?p.aprobado:b.portadaOk)||confirm('Este dibujo está aprobado. ¿Hacer uno nuevo? El anterior se conserva.'))nubeOk=await dibujar(b,p)}
  if(l==='editar'){const p=n==='portada'?null:b.paginas[+n],t=document.getElementById('ed'+n).value.trim();if(!t)throw new Error('Escribe qué quieres cambiar.');
   if(!(p?p.aprobado:b.portadaOk)||confirm('Este dibujo está aprobado. ¿Cambiarlo? El anterior se conserva.'))nubeOk=await dibujar(b,p,t)}
  if(l==='rechazar'){const p=b.paginas[+n];p.rechazado=!p.rechazado;if(p.rechazado)p.aprobado=false;cambiado(b);nubeOk=await guardar(b)}
  if(l==='restaurar'){if(n==='portada'){[b.portadaImg,b.portadaAnt]=[b.portadaAnt,b.portadaImg];b.portadaOk=false}else{const p=b.paginas[+n];[p.img,p.ant]=[p.ant,p.img];p.aprobado=p.rechazado=false}cambiado(b);nubeOk=await guardar(b)}
  if(l==='okportada'){b.portadaOk=!b.portadaOk;nubeOk=await guardar(b)}
  if(l==='hoja'){if(!b.ref?.ok||confirm('La referencia está aprobada. ¿Crear otra? Tendrás que aprobarla de nuevo.'))nubeOk=await hojaPersonajes(b)}
  if(l==='okhoja'){b.ref.ok=!b.ref.ok;nubeOk=await guardar(b)}
  if(l==='revisado'){b.revisado=!b.revisado;nubeOk=await guardar(b)}
  if(l==='faltan'){detener=false;for(let i=0;i<b.paginas.length;i++){if(await leerImg(b,b.paginas[i].img))continue;el.textContent=`⏳ Dibujando ${i+1} de ${b.paginas.length}…`;nubeOk=await dibujar(b,b.paginas[i])&&nubeOk;if(view()!==v||detener)break}}
  if(l==='aprobar'){b.paginas[+n].aprobado=!b.paginas[+n].aprobado;b.paginas[+n].rechazado=false;cambiado(b);nubeOk=await guardar(b)}
  if(l==='subir'||l==='bajarp'){const i=+n,j=i+(l==='subir'?-1:1);if(b.paginas[j]){[b.paginas[i],b.paginas[j]]=[b.paginas[j],b.paginas[i]];cambiado(b);nubeOk=await guardar(b)}}
  if(l==='quitarp'&&confirm('¿Quitar la página '+(+n+1)+'?')){b.paginas.splice(+n,1);cambiado(b);nubeOk=await guardar(b)}
  if(l==='anadir'){const idiomas=Object.keys(b.paginas[0]?.texto||{'español':''});b.paginas.push({texto:Object.fromEntries(idiomas.map(k=>[k,''])),escena:'',img:corto()});cambiado(b);nubeOk=await guardar(b)}
  if(l==='crearpdf'){
   if(b.paginas.some(p=>Object.values(p.texto).some(t=>!t.trim())))throw new Error('Hay páginas sin texto en algún idioma.');
   const r={errores:[],avisos:[],vista:[]};r['interior.pdf']=await interior(b,r);r['portada.pdf']=await tapa(b,r);archivos[id]=r;
   if(!r.errores.length){b.pdf={interior:hoy(),portada:hoy()};b.val=r.avisos;for(const n of ['interior.pdf','portada.pdf'])await put(`pdf:${id}/${n}`,r[n]);nubeOk=await guardar(b)}
  }
  if(l==='listo'){b.listo=!b.listo;nubeOk=await guardar(b)}
  if(!nubeOk)aviso='⚠️ Guardado solo en este teléfono. Se reintentará al abrir Mis libros.';
 }catch(err){show(`<h2>No se pudo</h2><p>${esc(err.message)}</p>${err.como?`<p>${esc(err.como)}</p>`:''}`)}
 ocupado=false;el.textContent=antes;el.disabled=false;
 if(repintar)await render();
});
