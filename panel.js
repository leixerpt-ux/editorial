/* Navegación, inicio, biblioteca, producción, publicación, créditos y perfil */
const P={
 inicio:'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',libros:'M12 6c-2-2-5-2-8-1v14c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v14',
 crear:'M12 5v14M5 12h14',produccion:'M4 6h10M4 12h16M4 18h7M18 4v4',perfil:'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-5 15-5 16 0',
 publicacion:'M12 16V4M7 9l5-5 5 5M4 20h16',creditos:'M12 3a9 9 0 100 18 9 9 0 000-18zM9 12l2 2 4-4',ajustes:'M4 7h16M4 17h16M9 4v6M15 14v6',
 ayuda:'M9 9a3 3 0 115 2c-1.4 1-2 1.5-2 3M12 18h.01',campana:'M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4',imagen:'M4 5h16v14H4zM4 16l5-5 5 5 3-3 3 3'};
const ic=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const MENU=[['','Inicio','inicio'],['libros','Mis libros','libros'],['crear','Crear','crear'],['produccion','Producción','produccion'],['perfil','Perfil','perfil']];
const EXTRA=[['publicacion','Publicación','publicacion'],['creditos','Créditos','creditos'],['ajustes','Configuración','ajustes']];
const filtro={q:'',estado:'',orden:'reciente'};
const fecha=d=>new Date(d).toLocaleDateString(LOC,{day:'numeric',month:'short'});
const nombre=()=>S.nombre||S.ses?.email?.split('@')[0]||'';

async function datos(){
 const bs=await todos(),ks=new Set(await llaves());
 for(const b of bs){
  const hay=n=>ks.has(`img:${b.id}/${n}`);
  const np=b.paginas.filter(p=>hay(p.img)).length;b.hayTapa=hay(b.portadaImg);b.hechas=np;b.etapas=etapas(b);b.hechas=np+(b.hayTapa?1:0);
  b.estado=estado(b,hay);b.sinNube=ks.has('pend:'+b.id);
  b.avance=Math.round(100*b.etapas.filter(e=>e.ok).length/b.etapas.length);
 }
 return{bs,ks};
}
function etapas(b){ // 9 etapas; "espera" = hecho pero falta tu aprobación
 const n=b.paginas.length,ap=b.paginas.filter(p=>p.aprobado).length,texto=n>0&&b.paginas.every(p=>Object.values(p.texto).every(t=>t.trim()));
 const e=(t,ok,det,pest,espera)=>({t,ok:!!ok,det,pest,espera:!ok&&!!espera});
 return[e('Idea',b.idea||b.titulo,'','contenido'),
  e('Concepto',b.titulo&&b.descripcion,'','contenido'),
  e('Historia',texto&&n>=11&&b.revisado,!texto?'Falta texto':n<11?'Mínimo 11 páginas':b.revisado?'':'Revisa y marca el texto','contenido',texto&&n>=11),
  e('Personajes',b.ref?.ok,b.ref?(b.ref.ok?'':'Aprueba la referencia'):'Sin referencia visual','personajes',b.ref),
  e('Ilustraciones',n&&ap===n,`${ap}/${n} aprobadas`,'dibujos',b.hechas>=n),
  e('Maquetación',b.maqueta||b.pdf,b.formato.replace('x',' × ')+' · '+nPag(b)+' páginas','diseno',true),
  e('Portada',b.hayTapa&&b.portadaOk,b.hayTapa?(b.portadaOk?'':'Aprueba la portada'):'Falta la portada','dibujos',b.hayTapa),
  e('Revisión',b.pdf,b.pdf&&b.val?.length?b.val.length+' advertencias':'Crea y revisa los PDF','pdf'),
  e('Exportación',b.listo,b.listo?'':'Confírmalo tras revisar en KDP','pdf',b.pdf)];
}
function linea(b,imgs){
 b.hayTapa=!!imgs[0];b.hechas=imgs.slice(1).filter(Boolean).length;const E=etapas(b),actual=E.findIndex(e=>!e.ok);
 return`<ol class="linea" aria-label="Progreso">${E.map((e,i)=>`<li class="${e.ok?'hecho':e.espera?'espera':''} ${i===actual?'actual':''}"><button data-p="etapa" data-t="${e.pest}"><em>${e.ok?'✓':e.espera?'!':i+1}</em><span>${e.t}</span></button></li>`).join('')}</ol>`;
}
async function movimientos(){
 if(!S.ses)return null;
 try{const r=await nube('/rest/v1/credit_transactions?select=tipo,costo,estado,creado&order=creado.desc&limit=200');return r.ok?await r.json():null}catch(e){return null}
}
function meses(fechas){ // conteo real de los últimos 6 meses
 const h=new Date();
 return[5,4,3,2,1,0].map(i=>{const m=new Date(h.getFullYear(),h.getMonth()-i,1);
  return[m.toLocaleDateString(LOC,{month:'short'}),fechas.filter(([f])=>{const d=new Date(f);return d.getMonth()===m.getMonth()&&d.getFullYear()===m.getFullYear()}).reduce((a,[,v])=>a+v,0)]});
}
function barras(titulo,serie,unidad){
 const max=Math.max(...serie.map(s=>s[1]));
 return`<div class="card"><h2>${titulo}</h2>${max?`<div class="graf">${serie.map(([m,v])=>`<button data-p="dato" data-t="${m}: ${v} ${unidad}" aria-label="${m}: ${v} ${unidad}"><span>${v||''}</span><i style="height:${v/max*78}%"></i>${m}</button>`).join('')}</div><p class="m" data-dato>Toca una barra para ver el detalle.</p>`:'<div class="vacio">Todavía no hay datos.</div>'}</div>`;
}
function dona(bs){
 const g={};bs.forEach(b=>g[b.estado]=(g[b.estado]||0)+1);const col=['#10233f','#14586a','#2fa59a','#9ad7cf','#e8a14a','#a8a39a'];let off=0;
 return`<div class="card"><h2>Estado de producción</h2>${bs.length?`<div class="dona"><svg viewBox="0 0 42 42">${Object.values(g).map((v,i)=>{const p=v/bs.length*100,c=`<circle cx="21" cy="21" r="15.9" fill="none" stroke="${col[i%6]}" stroke-width="7" stroke-dasharray="${p} ${100-p}" stroke-dashoffset="${-off}"/>`;off+=p;return c}).join('')}</svg>
 <div class="ley">${Object.entries(g).map(([k,v],i)=>`<div><i style="background:${col[i%6]}"></i>${k}: <b>${v}</b></div>`).join('')}</div></div>`:'<div class="vacio">Crea tu primer libro para ver su avance.</div>'}</div>`;
}
function avisos(bs){
 const a=[];
 if(!S.ses)a.push(['Entra con tu usuario','#texto']);
 for(const b of bs){if(b.sinNube)a.push([`“${b.titulo}” solo está en este teléfono`,'#libro/'+b.id]);
  else if(!b.listo&&b.hechas<b.paginas.length+1)a.push([`“${b.titulo}”: faltan ${b.paginas.length+1-b.hechas} dibujos`,'#libro/'+b.id])}
 if(saldo!=null&&saldo<10)a.push(['Te quedan pocos créditos','#creditos']);
 return a;
}
const tarjeta=(b,i)=>`<article class="libro" style="animation-delay:${Math.min(i,8)*40}ms">
 <a href="#libro/${b.id}" class="tapa" data-tapa="${b.hayTapa?b.id:''}" aria-label="Abrir">${b.hayTapa?'':tapaDibujada(b)}</a>
 <div class="info"><h2 data-nt>${esc(b.titulo)}</h2><span class="chip">${b.estado}</span>
 <span class="m" data-nt>${esc(Object.keys(b.paginas[0]?.texto||{}).join(', ')||b.idiomas||'')} · ${esc(b.edad||'')}</span><span class="m">Editado ${fecha(b.actualizado)}${b.sinNube?' · ⚠️ sin nube':''}</span>
 <div class="prog"><i style="width:${b.avance}%"></i></div>
 <a class="b" href="#libro/${b.id}">${b.listo?'ABRIR':'CONTINUAR'}</a><div class="fila"><button class="s" data-l="duplicar" data-id="${b.id}">Duplicar</button><button class="s" data-l="borrar" data-id="${b.id}">Eliminar</button></div></div></article>`;
async function portadas(bs){
 for(const el of document.querySelectorAll('[data-tapa]:not([data-tapa=""])')){
  const b=bs.find(x=>x.id===el.dataset.tapa),x=b&&await get(`img:${b.id}/${b.portadaImg}`);
  if(x){const u=URL.createObjectURL(x),i=new Image();i.alt='Portada';i.onload=()=>URL.revokeObjectURL(u);i.src=u;el.replaceChildren(i)}
 }
}
function listaLibros(bs){
 let l=bs.filter(b=>(b.titulo+' '+(b.idea||'')).toLowerCase().includes(filtro.q.toLowerCase())&&(!filtro.estado||b.estado===filtro.estado));
 if(filtro.orden==='titulo')l.sort((a,b)=>a.titulo.localeCompare(b.titulo));if(filtro.orden==='avance')l.sort((a,b)=>b.avance-a.avance);
 return l.length?l.map(tarjeta).join(''):`<div class="vacio">${bs.length?'Ningún libro coincide.':'Tu biblioteca está vacía.<br><a class="b" href="#crear">Crear mi primer libro</a>'}</div>`;
}

const VISTAS={
 async ''(){
  const{bs}=await datos(),mov=await movimientos(),s=S.ses?await verSaldo():null;if(s!=null)saldo=s;
  const h=new Date().getHours(),hola=h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches';
  const libros=meses(bs.map(b=>[b.creado,1])),dib=meses(bs.flatMap(b=>Object.values(b.imagenes||{}).map(i=>[i.fecha,1])));
  const dif=(s)=>s[4][1]?`${s[5][1]-s[4][1]>=0?'+':''}${s[5][1]-s[4][1]} vs. mes anterior`:'este mes: '+s[5][1];
  const k=(i,n,t,d)=>`<div class="kpi">${ic(i)}<b data-n="${n}">${n}</b>${t}<small class="m">${d}</small></div>`;
  const listos=bs.filter(b=>b.listo||b.pdf).length;
  return{html:`<div class="hero"><small>${new Date().toLocaleDateString(LOC,{weekday:'long',day:'numeric',month:'long'})}</small><h1>${hola}${nombre()?', '+esc(nombre()):''}</h1><small>${bs.length?'Tienes '+(bs.length-listos)+' libro(s) en producción.':'Empieza tu primer libro.'}</small><br><a class="b" href="#crear">Nuevo libro</a></div>
  ${bs.length?`<div class="card"><h2>Tus proyectos recientes</h2><div class="estante">${bs.slice(0,6).map(b=>`<a href="#libro/${b.id}" class="tapa mini" data-tapa="${b.hayTapa?b.id:''}">${b.hayTapa?'':tapaDibujada(b)}</a>`).join('')}</div><a class="b s" href="#libros">Abrir la biblioteca</a></div>`:''}
  <div class="kpis">${k('libros',bs.length,'Libros creados',dif(libros))}${k('produccion',bs.length-listos,'En producción','sin PDF final')}${k('publicacion',listos,'Terminados','con PDF validado')}
  ${k('imagen',bs.reduce((a,b)=>a+b.hechas,0),'Ilustraciones','guardadas en tus libros')}${k('creditos',saldo??'–','Créditos',saldo==null?'sin activar':'disponibles')}${k('crear',libros[5][1],'Producción del mes','libros nuevos')}</div>
  ${bs[0]?`<div class="card"><h2>Continuar</h2><p><span data-nt>${esc(bs[0].titulo)}</span> · <span>${bs[0].estado}</span></p><div class="prog"><i style="width:${bs[0].avance}%"></i></div><a class="b" href="#libro/${bs[0].id}">Seguir trabajando</a></div>`:''}
  <div class="dos">${barras('Libros creados',libros,'libros')}${barras('Ilustraciones por mes',dib,'ilustraciones')}${barras('Consumo de créditos',meses((mov||[]).filter(m=>m.estado==='cobrado').map(m=>[m.creado,m.costo])),'créditos')}${dona(bs)}</div>
  <div class="card"><h2>Actividad reciente</h2>${bs.length?`<ul class="pasos">${bs.slice(0,5).map(b=>`<li><a data-nt href="#libro/${b.id}">${esc(b.titulo)}</a><small class="m">${b.estado}<br>${fecha(b.actualizado)}</small></li>`).join('')}</ul>`:'<div class="vacio">Sin actividad todavía.</div>'}</div>
  <div class="fila"><a class="b s" href="#libros">Biblioteca</a><a class="b s" href="#publicacion">Mis archivos</a><a class="b s" href="#creditos">Créditos</a></div>`,bs};
 },
 async libros(){
  if(!sincronizado&&S.ses){sincronizado=true;sincronizar().then(()=>{if(view()==='libros'&&!document.activeElement?.matches('input,select'))render()}).catch(()=>sincronizado=false)}
  const{bs}=await datos(),op2=(v,t)=>op(v,t,filtro.orden);
  return{html:`<h1>Biblioteca</h1><p role="status">${esc(aviso)}</p>
  <input id="q" type="search" placeholder="Buscar por título o idea" value="${esc(filtro.q)}">
  <div class="fila"><select id="festado" aria-label="Filtrar">${op('','Todos los estados',filtro.estado)}${[...new Set(bs.map(b=>b.estado))].map(e=>op(e,e,filtro.estado)).join('')}</select>
  <select id="orden" aria-label="Ordenar">${op2('reciente','Más recientes')}${op2('titulo','Por título')}${op2('avance','Por avance')}</select></div>
  <div class="fila"><button class="s" data-p="vista">${S.lista?'Ver cuadrícula':'Ver lista'}</button><button class="s" data-l="recuperar">Recuperar de la nube</button></div>
  <div class="rej ${S.lista?'lista':''}" id="rej">${listaLibros(bs)}</div>`,bs};
 },
 async crear(){
  return{html:`<h1>Nuevo libro</h1><p class="m">La historia cuesta 2 créditos y cada dibujo 5. OpenAI cobra aparte.</p><div class="card">
  <label>Idea<textarea id="idea" rows="3" maxlength="200" placeholder="Camiones que hacen carreras de noche"></textarea></label><label>Personajes (opcional)<input id="pers" maxlength="85" placeholder="Turbo, un camión rojo miedoso"></label><label>Idiomas<input id="idiomas" value="español, inglés"></label><label>Edad<input id="edad" value="4 a 8 años"></label>
  <label>Dibujos (mínimo 11)<input id="num" type="number" inputmode="numeric" value="12" min="11" max="40"></label>${sel('estilo','Estilo',ESTILOS.map(e=>op(e,e)).join(''))}${sel('formato','Tamaño (pulgadas)',Object.keys(FORMATOS).map(f=>op(f,f.replace('x',' × '))).join(''))}
  <label><input id="juegos" type="checkbox" style="width:auto"> Con juegos de aprendizaje</label><button data-l="crear">Crear historia</button></div>`};
 },
 async produccion(){
  const{bs}=await datos();
  return{html:`<h1>Producción</h1>${bs.map(b=>{const i=b.etapas.findIndex(e=>!e.ok),s=b.etapas[i];return`<div class="card"><h2 data-nt>${esc(b.titulo)}</h2><div class="prog"><i style="width:${b.avance}%"></i></div><p class="m">${s?`Siguiente: ${s.t}${s.det?' · '+s.det:''}`:'Todas las etapas completas'}</p>
  <details><summary>Ver las 9 etapas</summary><ol class="pasos">${b.etapas.map((e,i)=>`<li class="${e.ok?'hecho':''}"><em>${e.ok?'✓':i+1}</em>${e.t}<small class="m">${e.det||(e.ok?'Hecho':e.espera?'Necesita aprobación':'Pendiente')}</small></li>`).join('')}</ol></details>
  <button data-p="ir" data-id="${b.id}" data-t="${s?.pest||'pdf'}">${s?'Continuar':'Revisar'}</button></div>`}).join('')||'<div class="vacio">No hay libros en producción.<br><a class="b" href="#crear">Crear libro</a></div>'}`};
 },
 async publicacion(){
  const{bs,ks}=await datos();
  return{html:`<h1>Publicación</h1><p class="m">Amazon no se publica desde aquí: tú subes los archivos en KDP.</p>${bs.map(b=>`<div class="card"><h2 data-nt>${esc(b.titulo)}</h2><span class="chip">${b.pdf?(b.val?.length?'Validado con advertencias':'Validado'):'No está listo para imprimir'}</span>
  <p class="m"><span data-nt>${esc(b.subtitulo||'')}</span><br><span data-nt>${esc(Object.keys(b.paginas[0]?.texto||{}).join(', '))} · ${esc(b.edad||'')}</span><br><span>${b.formato.replace('x',' × ')} · ${nPag(b)} páginas</span></p>
  <details><summary>Descripción, palabras clave y categorías</summary><div data-nt><p>${esc(b.descripcion||'')}</p><p>${esc((b.claves||[]).join(', '))}</p><p>${esc((b.categorias||[]).join(', '))}</p></div></details>
  <div class="fila">${['interior.pdf','portada.pdf'].filter(n=>ks.has(`pdf:${b.id}/${n}`)).map(n=>`<button data-p="archivo" data-id="${b.id}" data-n="${n}">⬇️ ${n}</button>`).join('')}</div>
  <button class="s" data-p="ir" data-id="${b.id}" data-t="pdf">${b.pdf?'Ver y copiar datos':'Preparar archivos'}</button></div>`).join('')||'<div class="vacio">Aquí aparecerán tus archivos finales.</div>'}
  <a class="b" target="_blank" rel="noopener" href="https://kdp.amazon.com/bookshelf">Abrir KDP</a><a class="b s" target="_blank" rel="noopener" href="https://kdp.amazon.com/en_US/help">Ayuda oficial de KDP</a>`};
 },
 async creditos(){
  const s=S.ses?await verSaldo():null,mov=await movimientos(),{bs}=await datos();if(s!=null)saldo=s;
  const titulo=t=>{const id=t.split(':')[1];return bs.find(b=>b.id===id)?.titulo};
  return{html:`<h1>Créditos</h1><div class="hero"><small>Disponibles</small><h1>${saldo??'Sin activar'}</h1><small>Historia: 2 · Dibujo o portada: 5. No es dinero de OpenAI.</small></div>
  ${barras('Consumo mensual',meses((mov||[]).filter(m=>m.estado==='cobrado').map(m=>[m.creado,m.costo])),'créditos')}
  <div class="card"><h2>Historial</h2>${mov?.length?`<ul class="pasos">${mov.slice(0,30).map(m=>`<li>${esc(m.tipo.split(':')[0])}${titulo(m.tipo)?' · '+esc(titulo(m.tipo)):''}<small class="m">${m.estado==='devuelto'?'devuelto':'−'+m.costo}<br>${fecha(m.creado)}</small></li>`).join('')}</ul>`:'<div class="vacio">Sin movimientos.</div>'}</div>
  <p class="m">La compra de paquetes todavía no existe.</p>`};
 },
 async perfil(){
  return{html:`<h1>Perfil</h1><div class="card"><label>Tu nombre<input id="nombre" value="${esc(S.nombre||'')}" placeholder="${esc(nombre())}"></label><label>Nombre de autor<input id="autor" value="${esc(S.autor||'')}"></label><p class="m">${S.ses?esc(S.ses.email):'Sin sesión'}</p>${S.ses?'<button class="s" data-a="logout">Cerrar sesión</button>':'<a class="b" href="#texto">Entrar</a>'}</div>
  <div class="card"><h2>Límite de gasto</h2><p class="m">Dibujos pedidos: ${usados()} de ${lim()}</p><input id="lim" type="number" inputmode="numeric" value="${lim()}" aria-label="Máximo de dibujos"></div>
  <a class="b s" href="#ajustes">Configuración de servicios</a><a class="b s" href="#creditos">Créditos</a><a class="b s" href="#publicacion">Publicación y archivos</a>`};
 },
 ajustes(){ // síncrona: las pruebas escriben su resultado justo después de pintar
  return{html:home().replace(/<a class="b" href="#libros">.*?<\/a>/,'')+`<div class="card"><h2>Actualizar Supabase</h2><p>Pega el SQL y ejecútalo. Luego pega la función en <b>editorial-ia → Code</b> y despliega.</p>
  <button data-l="copiarsql">Copiar SQL</button><a class="b s" target="_blank" rel="noopener" href="${dash('sql/new')}">Abrir editor SQL</a><button data-l="copiarfn">Copiar función</button><a class="b s" target="_blank" rel="noopener" href="${dash('functions/editorial-ia/code')}">Abrir mi función</a></div>`};
 }
};

let vistaAntes=null;
function marco(v,bs){
 const act=x=>(x===v||(x==='libros'&&v.startsWith('libro/'))||(x==='ajustes'&&SV[v]))?'aria-current="page"':'';
 let nav=$('.nav');if(!nav){nav=document.createElement('nav');nav.className='nav';document.body.append(nav)}
 nav.innerHTML=MENU.map(([h,t,i])=>`<a href="#${h}" ${act(h)}>${ic(i)}<span>${t}</span></a>`).join('')+EXTRA.map(([h,t,i])=>`<a class="extra" href="#${h}" ${act(h)}>${ic(i)}<span>${t}</span></a>`).join('')+'<button data-p="plegar" aria-label="Contraer menú">⇔</button>';
 const a=avisos(bs||[]),barra=document.createElement('div');barra.className='barra';
 barra.innerHTML=`<span class="marca"><img src="icono.svg" alt="">EDITORIAL</span><button class="ico" data-p="idioma" data-nt aria-label="Language / Idioma">${S.lang==='en'?'ES':'EN'}</button><button class="ico" data-p="avisos" aria-label="Notificaciones">${ic('campana')}${a.length?'<i class="punto"></i>':''}</button><a class="ico" href="#perfil" aria-label="Perfil">${ic('perfil')}</a><button class="ico" data-p="ayuda" aria-label="Ayuda">${ic('ayuda')}</button>`;
 barra.dataset.avisos=JSON.stringify(a);$('#app').prepend(barra);
}
let turno=0;
render=async function(){
 const v=view(),y=scrollY,mio=++turno;document.body.classList.toggle('plegado',!!S.plegado);
 try{
  let bs;
  if(v.startsWith('libro/'))await pantalla(v);
  else if(SV[v])$('#app').innerHTML=wizard(v).replace('href="#">← Volver','href="#ajustes">← Volver');
  else{let r=(VISTAS[v]||VISTAS[''])();if(r.then)r=await r;if(mio!==turno)return;$('#app').innerHTML=r.html;bs=r.bs;aviso=''}
  if(mio!==turno)return;
  bs??=(await datos()).bs;if(mio!==turno)return;
  $('.barra')?.remove();marco(v,bs);
  if(v!==vistaAntes){const m=$('#app');m.classList.remove('entrar');void m.offsetWidth;m.classList.add('entrar');scrollTo(0,0);contar()}else scrollTo(0,y);
  vistaAntes=v;portadas(bs);
 }catch(e){$('#app').textContent='Error: '+e.message}
};
function contar(){
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 document.querySelectorAll('[data-n]').forEach(el=>{const n=+el.dataset.n;if(!el.matches('b')||!(n>0))return;let t0;const f=t=>{t0??=t;const p=Math.min(1,(t-t0)/500);el.textContent=Math.round(n*p);if(p<1)requestAnimationFrame(f)};requestAnimationFrame(f)});
}
const AYUDA={'':'Este es tu resumen. Toca “Nuevo libro” para empezar.',libros:'Busca, filtra y abre tus libros. “Recuperar” trae los que están en la nube.',crear:'Escribe la idea y toca “Crear historia”.',produccion:'Cada libro muestra la etapa que le falta. Toca Continuar.',publicacion:'Descarga los PDF y súbelos tú en KDP.',creditos:'Los créditos limitan el gasto dentro de tu app.',perfil:'Tu nombre, autor, límite de dibujos y configuración.',ajustes:'Aquí se conectan GitHub, Supabase, OpenAI y KDP.'};
const ayudaPasos=help;
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-p]');if(!el)return;const{p,id,n,t}=el.dataset;
 if(p==='ayuda'){const v=view();if(SV[v])ayudaPasos();else show(`<h2>Ayuda</h2><p>${v.startsWith('libro/')?'Libro: pasa las hojas y edita. Texto y Dibujos: aprueba cada página. Personajes: crea una referencia. PDF: crea y revisa. Los cambios se guardan solos.':AYUDA[v]||AYUDA['']}</p>`)}
 if(p==='avisos'){const a=JSON.parse($('.barra').dataset.avisos);show(`<h2>Notificaciones</h2>${a.map(([t,h])=>`<a class="b s" data-a="close" href="${esc(h)}">${esc(t)}</a>`).join('')||'<p class="m">Nada requiere tu atención.</p>'}`)}
 if(p==='dato')el.closest('.card').querySelector('[data-dato]').textContent=t;
 if(p==='vista'){S.lista=!S.lista;save();render()}
 if(p==='plegar'){S.plegado=!S.plegado;save();document.body.classList.toggle('plegado',S.plegado)}
 if(p==='ir'){pest=t;location.hash='libro/'+id}
 if(p==='etapa'){pest=t;await cola;render()}
 if(p==='idioma'){S.lang=S.lang==='en'?'es':'en';save();location.reload()}
 if(p==='archivo'){const x=await get(`pdf:${id}/${n}`);if(x)compartir(x,n)}
});
document.addEventListener('input',async e=>{if(e.target.id==='q'){filtro.q=e.target.value;const{bs}=await datos();$('#rej').innerHTML=listaLibros(bs);portadas(bs)}});
document.addEventListener('change',e=>{
 if(e.target.id==='festado'||e.target.id==='orden'){filtro[e.target.id==='orden'?'orden':'estado']=e.target.value;render()}
 if(e.target.id==='nombre'){S.nombre=e.target.value.trim();save()}
});
$('#helpBtn')?.remove();
render();
