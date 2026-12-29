/* Etapa 2: crear libros, aprobar dibujos, exportar PDF */
const DB=new Promise((ok,no)=>{const r=indexedDB.open('edk',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const idb=(modo,fn)=>DB.then(d=>new Promise((ok,no)=>{const t=d.transaction('kv',modo),q=fn(t.objectStore('kv'));t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>no(t.error)}));
const get=k=>idb('readonly',s=>s.get(k)),put=(k,v)=>idb('readwrite',s=>s.put(v,k)),llaves=()=>idb('readonly',s=>s.getAllKeys());

const SQL2=`drop policy if exists "mis archivos de libros" on storage.objects;
create policy "mis archivos de libros" on storage.objects for all to authenticated
  using (bucket_id = 'libros' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'libros' and (storage.foldername(name))[1] = auth.uid()::text);`;

const uid=()=>JSON.parse(atob(S.ses.access.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub;
async function nube(ruta,opt={}){
 const t=await token();
 return fetch(c().url+ruta,{...opt,cache:'no-store',headers:{apikey:c().key,Authorization:'Bearer '+t,...opt.headers}});
}
async function guardar(b){
 await put('libro:'+b.id,b);
 try{const r=await nube('/rest/v1/libros?on_conflict=id',{method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'},body:JSON.stringify({id:b.id,titulo:b.titulo,datos:b})});return r.ok}catch(e){return false}
}
async function guardarImg(b,n,blob){
 await put(`img:${b.id}/${n}`,blob);
 try{const r=await nube(`/storage/v1/object/libros/${uid()}/${b.id}/${n}.jpg`,{method:'POST',headers:{'Content-Type':'image/jpeg','x-upsert':'true'},body:blob});return r.ok}catch(e){return false}
}
async function leerImg(b,n){
 let x=await get(`img:${b.id}/${n}`);if(x)return x;
 try{const r=await nube(`/storage/v1/object/authenticated/libros/${uid()}/${b.id}/${n}.jpg`);if(r.ok){x=await r.blob();if(!x.type.startsWith('image/'))return null;await put(`img:${b.id}/${n}`,x);return x}}catch(e){}
 return null;
}
async function funcion(cuerpo){
 needSb();const t=await token();
 const{r,d}=await req(c().url+'/functions/v1/editorial-ia',{method:'POST',headers:{apikey:c().key,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify(cuerpo)});
 if(r.ok&&d&&!d.error)return d;
 if(d?.error==='tipo_desconocido')throw new Error('La función de Supabase es la versión vieja. Actualízala (ver “Actualizar para crear libros”).');
 if(r.status===404)throw new Error('No encuentro la función editorial-ia en Supabase.');
 throw new Error(d?.detalle||d?.error||d?.message||'La función falló (código '+r.status+').');
}
const lim=()=>S.lim??40, usados=()=>S.usados??0;
let ocupado=false,aviso='',archivos={},urls=[];

async function pantalla(v){
 const app=$('#app');
 urls.forEach(URL.revokeObjectURL);urls=[];
 const volver=`<a class="b s" href="#${v==='libros'?'':'libros'}">← Volver</a>`;
 if(!S.ses){app.innerHTML=`<a class="b s" href="#">← Volver</a><div class="card"><h2>Primero entra con tu usuario</h2><p>Paso 6 de IA de textos.</p><a class="b" href="#texto">IR A ENTRAR</a></div>`;return}
 if(v==='libros'){
  const ks=(await llaves()).filter(k=>k.startsWith('libro:'));
  const bs=await Promise.all(ks.map(get));
  if(view()!==v)return;
  app.innerHTML=`${volver}<h1>Mis libros</h1>
  ${bs.map(b=>`<div class="card"><h2>${esc(b.titulo)}</h2><p class="m">${b.paginas.filter(p=>p.aprobado).length}/${b.paginas.length} dibujos aprobados</p><a class="b" href="#libro/${b.id}">ABRIR</a></div>`).join('')}
  <div class="card"><h2>➕ Libro nuevo</h2>
  <label>Idea<input id="idea" placeholder="Camiones que hacen carreras de noche"></label>
  <label>Idiomas<input id="idiomas" value="español, inglés"></label>
  <label>Edad<input id="edad" value="4 a 8 años"></label>
  <label>Dibujos (mínimo 11)<input id="num" type="number" inputmode="numeric" value="12" min="11" max="40"></label>
  <label><input id="juegos" type="checkbox" style="width:auto"> Con juegos de aprendizaje</label>
  <button data-l="crear">CREAR HISTORIA (gasta saldo)</button></div>
  <p role="status">${esc(aviso)}</p>
  <div class="card"><h2>Recuperar</h2><button class="s" data-l="recuperar">TRAER MIS LIBROS DE LA NUBE</button></div>
  <div class="card"><h2>Actualizar para crear libros (una sola vez)</h2>
  <p>1. Copia la función nueva, abre <b>editorial-ia</b> → <b>Code</b>, borra todo, pega y toca <b>Deploy updates</b>.</p>
  <button data-l="copiarfn">📋 COPIAR FUNCIÓN</button><a class="b s" target="_blank" rel="noopener" href="${dash('functions/editorial-ia/code')}">Abrir mi función</a>
  <p>2. Copia el permiso de guardado, pégalo en el editor SQL y toca <b>Run</b>.</p>
  <button data-l="copiarsql">📋 COPIAR PERMISO</button><a class="b s" target="_blank" rel="noopener" href="${dash('sql/new')}">Abrir editor SQL</a></div>
  <div class="card"><h2>Límite de gasto</h2><p>Dibujos pedidos: ${usados()} de ${lim()}</p><label>Máximo de dibujos<input id="lim" type="number" inputmode="numeric" value="${lim()}"></label></div>`;
  aviso='';return;
 }
 const b=await get('libro:'+v.split('/')[1]);
 if(view()!==v)return;
 if(!b){app.innerHTML=volver+'<p>No encontré ese libro.</p>';return}
 const imgs=await Promise.all(['portada',...b.paginas.map((_,i)=>i)].map(n=>leerImg(b,n)));
 if(view()!==v)return;
 const pic=x=>{if(!x)return'';const u=URL.createObjectURL(x);urls.push(u);return `<img class="test" alt="Dibujo" src="${u}">`};
 const tx=p=>Object.entries(p.texto).map(([k,t])=>`<p><b>${esc(k)}:</b> ${esc(t)}</p>`).join('');
 const listo=b.paginas.every(p=>p.aprobado)&&imgs[0];
 app.innerHTML=`${volver}<h1>${esc(b.titulo)}</h1>
 <div class="card"><h2>Detector de genérico</h2><p>Originalidad: <b>${esc(b.originalidad?.nota??'?')}/10</b></p><p>${esc((b.originalidad?.observaciones||[]).join(' · '))}</p><p class="m">Es la opinión de la IA, no una garantía.</p></div>
 <p role="status" class="ok">${esc(aviso)}</p>
 <div class="card"><h2>Portada</h2>${pic(imgs[0])}<button data-l="dibujar" data-n="portada">${imgs[0]?'REPETIR':'DIBUJAR PORTADA'}</button></div>
 <div class="card"><button data-l="faltan">DIBUJAR LAS PÁGINAS QUE FALTAN</button><p class="m">Uno por uno. No cierres la app.</p></div>
 ${b.paginas.map((p,i)=>`<div class="card ${p.aprobado?'done':''}"><h2>Página ${i+1}</h2>${tx(p)}${pic(imgs[i+1])}
 <button class="s" data-l="dibujar" data-n="${i}">${imgs[i+1]?'REPETIR':'DIBUJAR'}</button>
 ${imgs[i+1]?`<button data-l="aprobar" data-n="${i}">${p.aprobado?'✅ Aprobada (tocar para quitar)':'APROBAR'}</button>`:''}</div>`).join('')}
 <div class="card"><h2>PDF para KDP</h2>${listo?`<label>Nombre de autor<input id="autor" value="${esc(S.autor||'')}"></label>
 <button data-l="interior">CREAR PDF INTERIOR</button><button data-l="tapa">CREAR PDF DE PORTADA</button>
 ${Object.entries(archivos[b.id]||{}).map(([n])=>`<button class="s" data-l="bajar" data-n="${n}">⬇️ GUARDAR ${n}</button>`).join('')}
 <p class="m">Tamaño 8.5 × 11, blanco y negro, papel blanco, sin sangrado en el interior. Revisa la vista previa de KDP y pide una copia de prueba.</p>`:'<p>Aprueba todas las páginas y dibuja la portada.</p>'}</div>
 <div class="card"><h2>Textos para KDP</h2>${[['Título',b.titulo],['Subtítulo',b.subtitulo],['Descripción',b.descripcion],['Palabras clave',(b.claves||[]).join('\n')]].map(([n,t],i)=>`<p><b>${n}</b><br>${esc(t)}</p><button class="s" data-l="copiar" data-n="${i}">COPIAR ${n.toUpperCase()}</button>`).join('')}<p class="m">En KDP declara que el texto y las imágenes se generaron con IA.</p></div>`;
 aviso='';
}

async function dibujar(b,n){
 if(usados()>=lim())throw new Error('Llegaste a tu límite de dibujos. Súbelo en Mis libros si quieres continuar.');
 const d=await funcion({tipo:'dibujo',portada:n==='portada',personaje:b.personaje,escena:n==='portada'?b.escena_portada:b.paginas[n].escena});
 S.usados=usados()+1;save();
 const blob=await(await fetch('data:image/jpeg;base64,'+d.imagen)).blob();
 const ok=await guardarImg(b,n,blob);
 if(n!=='portada')b.paginas[n].aprobado=false;
 delete archivos[b.id];await guardar(b);
 return ok;
}

/* ---------- PDF ---------- */
function lienzo(w,h){const k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#000';x.textAlign='center';x.textBaseline='top';return[k,x]}
const jpg=k=>new Promise((ok,no)=>k.toBlob(b=>b?ok(b):no(new Error('El iPhone se quedó sin memoria. Cierra otras apps.')),'image/jpeg',.92));
function lineas(x,t,max){
 const partes=/\s/.test(t)?t.split(/(\s+)/):[...t];const L=[''];
 for(const p of partes){if(x.measureText(L[L.length-1]+p).width>max&&L[L.length-1].trim())L.push(p.trimStart());else L[L.length-1]+=p}
 return L;
}
function escribir(x,t,cx,y,max,px,peso=''){
 x.font=`${peso} ${px}px -apple-system,system-ui,sans-serif`;x.direction=/[\u0590-\u08FF]/.test(t)?'rtl':'ltr';
 for(const l of lineas(x,t,max)){x.fillText(l,cx,y);y+=px*1.3}
 return y;
}
function encajar(x,img,X,Y,W,H){const e=Math.min(W/img.width,H/img.height),w=img.width*e,h=img.height*e;x.drawImage(img,X+(W-w)/2,Y+(H-h)/2,w,h)}
async function blancoNegro(blob){
 const i=await createImageBitmap(blob);const[k,x]=lienzo(i.width,i.height);x.drawImage(i,0,0);
 const d=x.getImageData(0,0,k.width,k.height),p=d.data;
 for(let j=0;j<p.length;j+=4){let g=.3*p[j]+.59*p[j+1]+.11*p[j+2];g=g>200?255:g<90?0:g;p[j]=p[j+1]=p[j+2]=g}
 x.putImageData(d,0,0);return k;
}
async function pdf(paginas){
 const partes=[],pos=[];let largo=0;const enc=new TextEncoder();
 const w=s=>{const u=typeof s==='string'?enc.encode(s):s;partes.push(u);largo+=u.size??u.length};
 const obj=(n,dic,flujo)=>{pos[n]=largo;w(`${n} 0 obj\n${dic}\n`);if(flujo!==undefined){w('stream\n');w(flujo);w('\nendstream\n')}w('endobj\n')};
 w('%PDF-1.4\n');let n=3;const hijos=[];
 for(const p of paginas){
  const pid=n++,cid=n++,dim=`[0 0 ${p.w} ${p.h}]`;hijos.push(pid+' 0 R');
  if(p.img){const iid=n++,cont=`q ${p.w} 0 0 ${p.h} 0 0 cm /I Do Q`;
   obj(pid,`<</Type/Page/Parent 2 0 R/MediaBox ${dim}/Resources<</XObject<</I ${iid} 0 R>>>>/Contents ${cid} 0 R>>`);
   obj(cid,`<</Length ${cont.length}>>`,cont);
   obj(iid,`<</Type/XObject/Subtype/Image/Width ${p.px}/Height ${p.py}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.img.size}>>`,p.img);
  }else{obj(pid,`<</Type/Page/Parent 2 0 R/MediaBox ${dim}/Resources<<>>/Contents ${cid} 0 R>>`);obj(cid,'<</Length 0>>','')}
 }
 obj(1,'<</Type/Catalog/Pages 2 0 R>>');obj(2,`<</Type/Pages/Count ${hijos.length}/Kids[${hijos.join(' ')}]>>`);
 const x=largo;w(`xref\n0 ${n}\n0000000000 65535 f \n`);for(let i=1;i<n;i++)w(String(pos[i]).padStart(10,'0')+' 00000 n \n');
 w(`trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
 return new Blob(partes,{type:'application/pdf'});
}
const hoja=async k=>({w:612,h:792,px:k.width,py:k.height,img:await jpg(k)}),vacia={w:612,h:792};
async function interior(b){
 const[k,x]=lienzo(2550,3300);let y=escribir(x,b.titulo,1275,1100,2100,130,'bold');escribir(x,S.autor||'',1275,y+120,2100,70);
 const out=[await hoja(k),vacia];
 for(let i=0;i<b.paginas.length;i++){
  const img=await leerImg(b,i);if(!img)throw new Error('Falta el dibujo '+(i+1));
  const[k,x]=lienzo(2550,3300);let y=170;
  for(const t of Object.values(b.paginas[i].texto))y=escribir(x,t,1275,y,2250,75)+25;
  if(y>1200)throw new Error('El texto de la página '+(i+1)+' es demasiado largo. Crea el libro con menos idiomas.');
  encajar(x,await blancoNegro(img),150,y+30,2250,3150-y-30);
  out.push(await hoja(k),vacia);
 }
 if(out.length<24)throw new Error('KDP necesita al menos 24 páginas: usa 11 dibujos o más.');
 return pdf(out);
}
async function tapa(b){
 const paginas=2+b.paginas.length*2,lomo=paginas*.002252,anchoIn=17.25+lomo,altoIn=11.25;
 const W=Math.round(anchoIn*300),H=3375;const[k,x]=lienzo(W,H);
 const img=await createImageBitmap(await leerImg(b,'portada'));
 const frente=W-2588,e=Math.max(2588/img.width,H/img.height);
 x.save();x.beginPath();x.rect(frente,0,2588,H);x.clip();x.drawImage(img,frente+(2588-img.width*e)/2,(H-img.height*e)/2,img.width*e,img.height*e);x.restore();
 x.font='bold 170px sans-serif';const n=lineas(x,b.titulo,2100).length;
 x.fillStyle='rgba(255,255,255,.92)';x.fillRect(frente+120,180,2300,n*221+80);x.fillStyle='#000';
 escribir(x,b.titulo,frente+1275,220,2100,170,'bold');
 if(S.autor){x.fillStyle='rgba(255,255,255,.92)';x.fillRect(frente+500,3000,1550,160);x.fillStyle='#000';escribir(x,S.autor,frente+1275,3040,1450,75)}
 escribir(x,b.descripcion,1300,450,1900,70);
 return pdf([{w:+(anchoIn*72).toFixed(2),h:altoIn*72,px:W,py:H,img:await jpg(k)}]);
}

document.addEventListener('change',e=>{if(e.target.id==='lim'){S.lim=Math.max(0,+e.target.value||0);save()}if(e.target.id==='autor'){S.autor=e.target.value.trim();delete archivos[view().split('/')[1]];save()}});
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-l]');if(!el)return;const{l,n}=el.dataset,v=view();
 if(l==='copiarfn'||l==='copiarsql'){navigator.clipboard.writeText(l==='copiarfn'?FN:SQL2).then(()=>el.textContent='✅ Copiado',()=>alert('No pude copiar. Abre la app en Safari e inténtalo otra vez.'));return}
 const id=v.split('/')[1];
 if(l==='bajar'){const f=new File([archivos[id][n]],n,{type:'application/pdf'});
  if(navigator.canShare?.({files:[f]}))navigator.share({files:[f]}).catch(()=>{});else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=n;a.click()}return}
 if(ocupado)return show('<p>Espera a que termine lo que está haciendo.</p>');
 const b=id?await get('libro:'+id):null;
 if(l==='copiar'){const t=[b.titulo,b.subtitulo,b.descripcion,(b.claves||[]).join('\n')][+n]||'';navigator.clipboard.writeText(t).then(()=>el.textContent='✅ Copiado');return}
 ocupado=true;el.disabled=true;const antes=el.textContent;el.textContent='⏳ Trabajando…';
 let nubeOk=true;
 try{
  if(l==='crear'){
   const idea=$('#idea').value.trim();if(!idea)throw new Error('Escribe la idea del libro.');
   const num=Math.min(40,Math.max(11,+$('#num').value||12));
   const d=await funcion({tipo:'plan',idea,idiomas:$('#idiomas').value,edad:$('#edad').value,num,juegos:$('#juegos').checked});
   const nuevo={...d.plan,id:crypto.randomUUID()};
   if(!(nubeOk=await guardar(nuevo)))aviso='Guardado solo en este teléfono.';
   location.hash='libro/'+nuevo.id;
  }
  if(l==='recuperar'){const r=await nube('/rest/v1/libros?select=datos');if(!r.ok)throw new Error('No pude leer la nube (código '+r.status+').');
   const f=await r.json();for(const x of f)if(!await get('libro:'+x.datos.id))await put('libro:'+x.datos.id,x.datos);aviso=f.length+' libro(s) en la nube.'}
  if(l==='dibujar')nubeOk=await dibujar(b,n==='portada'?n:+n);
  if(l==='faltan'){for(let i=0;i<b.paginas.length;i++){if(await leerImg(b,i))continue;el.textContent=`⏳ Dibujando ${i+1} de ${b.paginas.length}…`;nubeOk=await dibujar(b,i)&&nubeOk;if(view()!==v)break}}
  if(l==='aprobar'){b.paginas[+n].aprobado=!b.paginas[+n].aprobado;delete archivos[id];await guardar(b)}
  if(l==='interior'||l==='tapa'){const nombre=l==='interior'?'interior.pdf':'portada.pdf';(archivos[id]??={})[nombre]=await(l==='interior'?interior(b):tapa(b));aviso=nombre+' listo. Guárdalo abajo, en PDF para KDP.'}
  if(!nubeOk)aviso='⚠️ Guardado solo en este teléfono: falta el permiso de la nube (Mis libros → Actualizar).';
 }catch(err){show(`<h2>No se pudo</h2><p>${esc(err.message)}</p>${err.como?`<p>${esc(err.como)}</p>`:''}`)}
 ocupado=false;el.textContent=antes;el.disabled=false;
 if(view().startsWith('libro'))pantalla(view());
});
