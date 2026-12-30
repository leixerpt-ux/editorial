/* Bienvenida, código de conexión, recuperar contraseña y copia de seguridad */
const refSb=()=>c().url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1]||'';
const claveDatos=()=>btoa(unescape(encodeURIComponent(JSON.stringify({url:c().url,key:c().key,user:c().user,repo:c().repo,autor:S.autor||''}))));
const clavePublica=k=>{if(/^sb_publishable_[\w-]+$/.test(k))return true;try{return JSON.parse(atob(k.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon'}catch(e){return false}};

function conectar(texto){
 let d;try{d=JSON.parse(decodeURIComponent(escape(atob(texto.replace(/\s/g,'')))))}catch(e){throw new Error('Ese código está incompleto. Cópialo otra vez.')}
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(d.url||'')||!clavePublica(d.key||''))throw new Error('El código no es de Editorial.');
 for(const k of ['url','key','user','repo'])if(d[k])setKey(k,d[k]);
 if(d.autor&&!S.autor)S.autor=d.autor;save();
}

const acceso=()=>`<div class="card"><h2>Entrar</h2><input id="em" type="email" placeholder="Correo" autocomplete="username"><input id="pw" type="password" placeholder="Contraseña" autocomplete="current-password"><button data-a="login">ENTRAR</button><div id="r-login" role="status"></div><button class="s" data-e2="olvide">Olvidé mi contraseña</button></div>`;
const pegar=`<div class="card"><h2>¿Ya la tenías configurada?</h2><p class="m">En tu app anterior: Perfil → Copiar mi código. Pégalo aquí.</p><textarea id="codigo" rows="3" aria-label="Código de conexión" autocapitalize="none" autocorrect="off"></textarea><button data-e2="conectar">Conectar</button></div>`;

const inicioBase=VISTAS[''],perfilBase=VISTAS.perfil;
VISTAS['']=async()=>{
 const r=await inicioBase();
 if(!c().url||!c().key)r.html=`<div class="hero"><h1>Bienvenido a Editorial</h1><small>Crea libros para colorear y prepáralos para Amazon KDP.</small><br><a class="b" href="#db">Configurar por primera vez</a></div>${pegar}`+r.html;
 else if(!S.ses)r.html=acceso()+r.html;
 return r;
};
VISTAS.perfil=async()=>{
 const r=await perfilBase();
 r.html+=`<div class="card"><h2>Copia de seguridad</h2><p class="m">Guarda tus libros y dibujos en un archivo. No incluye claves ni contraseñas.</p><button data-e2="exportar">Crear copia</button>
 <label>Restaurar desde un archivo<input id="copia" type="file" accept=".json,application/json"></label><p role="status" data-copia></p></div>
 <div class="card"><h2>Otro teléfono o icono nuevo</h2><p class="m">El código lleva tu dirección y clave pública de Supabase, sin claves secretas. Úsalo solo tú.</p>${c().url&&c().key?'<button class="s" data-e2="codigo">Copiar mi código</button>':''}${S.ses?'':'<a class="b s" href="#">Entrar o conectar</a>'}</div>`;
 return r;
};

/* ---------- Copia de seguridad ---------- */
const a64=b=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.onerror=()=>no(f.error);f.readAsDataURL(b)});
const de64=t=>new Blob([Uint8Array.from(atob(t),x=>x.charCodeAt(0))],{type:'image/jpeg'});
let copiaLista=null;
async function exportar(){
 const libros=await todos(),partes=[`{"app":"editorial","v":1,"fecha":"${hoy()}","libros":${JSON.stringify(libros)},"imagenes":{`];
 let n=0,faltan=0;
 for(const b of libros){
  const actuales=[b.portadaImg,...b.paginas.map(p=>p.img)];
  for(const m of await nombresImg(b)){
   const x=await leerImg(b,m);
   if(!x){if(actuales.includes(m)&&b.imagenes?.[m])faltan++;continue}
   partes.push((n++?',':'')+JSON.stringify(b.id+'/'+m)+':"',await a64(x),'"');
  }
 }
 partes.push('}}');
 return{blob:new Blob(partes,{type:'application/json'}),libros:libros.length,imagenes:n,faltan};
}
async function restaurar(texto){
 let d;try{d=JSON.parse(texto)}catch(e){throw new Error('El archivo está dañado o incompleto. No se cambió nada.')}
 const bien=b=>/^[0-9a-f-]{36}$/i.test(b?.id||'')&&typeof b.titulo==='string'&&Array.isArray(b.paginas)&&b.paginas.every(p=>p&&typeof p.texto==='object'&&(p.img===undefined||/^[\w-]+$/.test(p.img)));
 if(d?.app!=='editorial'||!Array.isArray(d.libros)||!d.libros.every(bien))throw new Error('No es una copia de Editorial. No se cambió nada.');
 const res={libros:0,iguales:0,imagenes:0,sinNube:0},ids=new Set(d.libros.map(b=>b.id));
 for(const x of d.libros){
  const l=await get('libro:'+x.id);
  if(l&&(l.actualizado||'')>=(x.actualizado||'')){res.iguales++;continue} // nunca pisa algo más nuevo
  if(!FORMATOS[x.formato])delete x.formato;if(!PAPELES[x.papel])delete x.papel;
  const b=normal(x);delete b.pdf;delete b.listo;delete b.val;
  await put('libro:'+b.id,b);res.libros++;
  if(!await subirFila(b)){await put('pend:'+b.id,1);res.sinNube++}
 }
 for(const[k,v]of Object.entries(d.imagenes||{})){
  const[id,n,mas]=k.split('/');if(mas||!ids.has(id)||!/^[\w-]+$/.test(n||'')||await get('img:'+k))continue;
  await guardarImg({id},n,de64(v));res.imagenes++;
 }
 return res;
}

document.addEventListener('change',async e=>{
 if(e.target.id!=='copia'||!e.target.files[0])return;
 const out=$('[data-copia]'),f=e.target.files[0];e.target.value='';out.textContent='⏳ Restaurando…';
 try{await cola;const r=await restaurar(await f.text());
  out.textContent=`✅ Restaurados: ${r.libros} libro(s) y ${r.imagenes} dibujo(s). Sin cambios: ${r.iguales}.${r.sinNube?' Falta subir a la nube: entra con tu usuario y abre Mis libros.':''}`;
 }catch(err){out.textContent='❌ '+err.message}
});

/* ---------- Botones ---------- */
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-e2]');if(!el)return;const a=el.dataset.e2;
 if(a==='bajarcopia'){compartir(copiaLista,'editorial-copia-'+hoy().slice(0,10)+'.json');return}
 const antes=el.textContent;el.disabled=true;
 try{
  if(a==='conectar'){conectar($('#codigo').value);await render();return}
  if(a==='codigo'){await navigator.clipboard.writeText(claveDatos());el.textContent='✅ Código copiado';el.disabled=false;return}
  if(a==='exportar'){el.textContent='⏳ Preparando…';const r=await exportar();copiaLista=r.blob;
   show(`<h2>Copia lista</h2><p>${r.libros} libro(s), ${r.imagenes} dibujo(s), ${(r.blob.size/1048576).toFixed(1)} MB.</p>${r.faltan?`<p class="no">⚠️ No pude incluir ${r.faltan} dibujo(s). Entra con tu usuario y vuelve a crear la copia.</p>`:''}<button data-e2="bajarcopia">Guardar archivo</button>`)}
  if(a==='olvide'){needSb();const correo=$('#em').value.trim();if(!correo)throw new Error('Escribe tu correo arriba y vuelve a tocar.');
   const vuelta=location.origin+location.pathname+'?p='+refSb()+'&k='+encodeURIComponent(c().key);
   const{r}=await req(c().url+'/auth/v1/recover?redirect_to='+encodeURIComponent(vuelta),{method:'POST',headers:{apikey:c().key,'Content-Type':'application/json'},body:JSON.stringify({email:correo})});
   if(!r.ok)throw new Error(r.status===429?'Pediste demasiados correos. Espera una hora.':'Supabase no pudo enviar el correo (código '+r.status+').');
   $('#r-login').textContent='✅ Si ese correo existe, llegará un enlace. Ábrelo y escribe la contraseña nueva.'}
  if(a==='nueva'){const p=$('#pw1').value,out=$('#r-nueva');
   if(p.length<8){out.textContent='Usa al menos 8 caracteres.'}else if(p!==$('#pw2').value){out.textContent='No coinciden.'}else{
    const{r}=await req(`https://${vuelta.p}.supabase.co/auth/v1/user`,{method:'PUT',headers:{apikey:vuelta.k,Authorization:'Bearer '+vuelta.token,'Content-Type':'application/json'},body:JSON.stringify({password:p})});
    out.textContent=r.ok?'✅ Contraseña cambiada. Vuelve a tu app y entra con la nueva.':'❌ El enlace venció o ya se usó. Pide otro.'}}
 }catch(err){show(`<h2>No se pudo</h2><p>${esc(err.message)}</p><p>${esc(err.como||'')}</p>`)}
 el.textContent=antes;el.disabled=false;
});

/* ---------- Regreso desde el correo de recuperación ---------- */
let vuelta=null;
(()=>{
 const q=new URLSearchParams(location.search),h=new URLSearchParams(location.hash.slice(1)),p=q.get('p'),k=q.get('k');
 if(!p&&!h.get('error_description'))return;
 history.replaceState(null,'',location.pathname); // no dejar el permiso en la dirección
 if(h.get('error_description'))return show('<h2>Enlace no válido</h2><p>Venció o ya se usó. Pide otro desde “Olvidé mi contraseña”.</p>');
 if(h.get('type')!=='recovery'||!/^[a-z0-9]+$/.test(p)||!clavePublica(k||'')||(refSb()&&refSb()!==p))return;
 vuelta={p,k,token:h.get('access_token')};
 show(`<h2>Contraseña nueva</h2><p class="m">Proyecto ${esc(p)}</p><input id="pw1" type="password" placeholder="Contraseña nueva" autocomplete="new-password"><input id="pw2" type="password" placeholder="Repítela" autocomplete="new-password"><button data-e2="nueva">Guardar contraseña</button><p id="r-nueva" role="status"></p>`);
})();
render();
