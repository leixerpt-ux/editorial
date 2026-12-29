const K='edk_estado';
let S={done:{},ok:{},cfg:{},ses:null};
try{S=Object.assign(S,JSON.parse(localStorage.getItem(K)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(K,JSON.stringify(S))}catch(e){}};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const SQL=`create table if not exists public.libros (
  id uuid primary key default gen_random_uuid(),
  propietario uuid not null default auth.uid(),
  titulo text not null,
  datos jsonb not null default '{}',
  creado timestamptz not null default now()
);
alter table public.libros enable row level security;
drop policy if exists "solo mis libros" on public.libros;
create policy "solo mis libros" on public.libros for all to authenticated
  using (propietario = auth.uid()) with check (propietario = auth.uid());
grant select, insert, update, delete on public.libros to authenticated;
insert into storage.buckets (id, name, public) values ('libros','libros',false)
  on conflict (id) do nothing;
create or replace function public.estado_editorial() returns json
language sql security definer set search_path = '' as $$
  select json_build_object(
    'tabla', to_regclass('public.libros') is not null,
    'almacen', exists(select 1 from storage.buckets where id = 'libros'));
$$;
grant execute on function public.estado_editorial() to anon, authenticated;`;

const FN=`const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const u = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", {
      headers: { Authorization: req.headers.get("authorization") ?? "", apikey: req.headers.get("apikey") ?? "" },
    });
    const user = u.ok ? await u.json() : null;
    const owner = (Deno.env.get("OWNER_EMAIL") ?? "").trim().toLowerCase();
    if (!owner) return out({ error: "falta_owner" }, 500);
    if (!user || user.email?.toLowerCase() !== owner) return out({ error: "no_autorizado" }, 403);
    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return out({ error: "falta_clave" }, 500);

    const body = await req.json();
    const { tipo } = body;
    const api = (path: string, body: unknown) => fetch("https://api.openai.com/v1/" + path, {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (tipo === "texto") {
      const r = await api("responses", {
        model: Deno.env.get("MODELO_TEXTO") || "gpt-6-luna",
        input: "Escribe en dos frases el inicio de un cuento infantil original, en español y luego en inglés.",
      });
      const d = await r.json();
      if (!r.ok) return out({ error: "openai", detalle: d.error?.message }, 502);
      const texto = (d.output ?? []).flatMap((o: any) => o.content ?? []).map((c: any) => c.text ?? "").join("");
      return out({ texto });
    }
    if (tipo === "imagen") {
      const r = await api("images/generations", {
        model: Deno.env.get("MODELO_IMAGEN") || "gpt-image-2.6-flare",
        prompt: "Coloring book page for children: a friendly original little fox in a garden. Thick clean black outlines, pure white background, no gray, no shading, no text.",
        size: "1024x1024",
        quality: "low",
      });
      const d = await r.json();
      if (!r.ok) return out({ error: "openai", detalle: d.error?.message }, 502);
      return out({ imagen: d.data[0].b64_json });
    }
    if (tipo === "plan") {
      const num = Math.min(40, Math.max(11, Number(body.num) || 12));
      const limpio = (x: unknown) => String(x ?? "").slice(0, 300);
      const pedido = \`Crea un libro infantil para colorear con historia. Idea: \${limpio(body.idea)}. Idiomas: \${limpio(body.idiomas)}. Edad: \${limpio(body.edad)}. Exactamente \${num} páginas.
Personajes originales (nunca de marcas, películas ni series), con identidad propia; una enseñanza que salga de lo que pasa, sin sermón. Nada genérico: si algo suena a cliché, cámbialo antes de responder.
\${body.juegos ? "Incluye en varias páginas un juego que se resuelva mirando o coloreando el dibujo (contar, buscar, emparejar)." : ""}
Texto de cada página: máximo 25 palabras por idioma. Responde SOLO con JSON:
{"titulo":"","subtitulo":"","descripcion":"en el primer idioma","claves":["7 frases"],"personaje":"descripción visual detallada en inglés de los personajes","escena_portada":"en inglés","originalidad":{"nota":0,"observaciones":["qué aún es común"]},"paginas":[{"texto":{"nombre del idioma":"texto"},"escena":"en inglés, sin letras"}]}\`;
      const r = await api("responses", { model: Deno.env.get("MODELO_TEXTO") || "gpt-6-luna", input: pedido });
      const d = await r.json();
      if (!r.ok) return out({ error: "openai", detalle: d.error?.message }, 502);
      const texto = (d.output ?? []).flatMap((o: any) => o.content ?? []).map((c: any) => c.text ?? "").join("");
      const plan = JSON.parse(texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1));
      if (!Array.isArray(plan.paginas) || !plan.paginas.length) return out({ error: "plan_incompleto" }, 502);
      return out({ plan });
    }
    if (tipo === "dibujo") {
      const estilo = body.portada
        ? "Colorful children's book cover illustration, vivid, leave calm space at the top. No text or letters."
        : "Coloring book page for children. Thick clean black outlines only, pure white background, no gray, no shading, no fill, no text or letters.";
      const r = await api("images/generations", {
        model: Deno.env.get("MODELO_IMAGEN") || "gpt-image-2.6-flare",
        prompt: \`\${estilo} Characters (keep identical on every page): \${String(body.personaje).slice(0, 1500)}. Scene: \${String(body.escena).slice(0, 800)}\`,
        size: Deno.env.get("TAMANO_IMAGEN") || "2048x2560",
        quality: "medium",
        output_format: "jpeg",
        output_compression: 92,
      });
      const d = await r.json();
      if (!r.ok) return out({ error: "openai", detalle: d.error?.message }, 502);
      return out({ imagen: d.data[0].b64_json });
    }
    return out({ error: "tipo_desconocido" }, 400);
  } catch (e) {
    return out({ error: "interno", detalle: String(e) }, 500);
  }
});`;

const c=()=>S.cfg;
const pid=()=>{const m=/^https:\/\/([a-z0-9]+)\.supabase\.co$/.exec(c().url||'');return m?m[1]:'_'};
const dash=p=>`https://supabase.com/dashboard/project/${pid()}/${p}`;
const repo=()=>c().user&&c().repo?`https://github.com/${encodeURIComponent(c().user)}/${encodeURIComponent(c().repo)}`:null;
const L=(t,u)=>({t,u});

// Cada paso: [título, instrucciones, botón, extra]
const SV={
github:{n:'GitHub',para:'Guarda la app y la publica en internet.',why:'Sin esto no tendrías un enlace para abrirla en tu iPhone.',signup:'https://github.com/signup',test:true,steps:()=>[
 ['Crear cuenta o entrar','Si ya tienes cuenta, solo inicia sesión.',L('Abrir GitHub','https://github.com/signup')],
 ['Crear un repositorio NUEVO','Nombre sugerido: <b>editorial</b>. Marca <b>Public</b> y toca <b>Create repository</b>. No uses el repositorio de otra app: podrías reemplazarla.',L('Crear repositorio','https://github.com/new')],
 ['Escribe tu usuario y repositorio','Cópialos tal como aparecen en GitHub.',null,'gh'],
 ['Subir los archivos','Descomprime el ZIP en la app Archivos. Toca <b>choose your files</b>, selecciona todos los archivos y luego <b>Commit changes</b>.',repo()&&L('Abrir la subida',repo()+'/upload/main')],
 ['Activar GitHub Pages','En Branch elige <b>main</b> y <b>/ (root)</b>, toca <b>Save</b> y espera unos minutos.',repo()&&L('Abrir Pages',repo()+'/settings/pages')],
 ['Probar tu enlace','Toca PROBAR CONEXIÓN. Después podrás abrir tu app.',null,'link']]},
db:{n:'Base de datos (Supabase)',para:'Guarda tus libros para recuperarlos.',why:'Si cambias de teléfono o borras Safari, tus libros no deben perderse.',signup:'https://supabase.com/dashboard/sign-up',test:true,steps:()=>[
 ['Crear cuenta','Puedes entrar con tu cuenta de GitHub.',L('Abrir Supabase','https://supabase.com/dashboard/sign-up')],
 ['Crear proyecto','Nombre: <b>editorial</b>. Guarda la contraseña de la base de datos en un lugar seguro. Elige el plan Free si aparece y una región de Norteamérica.',L('Nuevo proyecto','https://supabase.com/dashboard/new')],
 ['Conectar la app','Copia la <b>Project URL</b> (https://….supabase.co) y la clave <b>Publishable</b> (empieza por sb_publishable_). Nunca pegues una clave “secret”.',L('Ver dónde están','https://supabase.com/dashboard/project/_/settings/api-keys'),'sb'],
 ['Preparar la base y el almacén','1. Toca COPIAR. 2. Abre el editor SQL. 3. Pega y toca <b>Run</b>. Debe decir Success. No necesitas entender el texto.',L('Abrir editor SQL',dash('sql/new')),'sql'],
 ['Crear tu usuario privado','Toca <b>Add user → Create new user</b>. Usa tu correo y una contraseña nueva, con Auto Confirm activado.',L('Abrir usuarios',dash('auth/users'))],
 ['Cerrar el registro a extraños','Desactiva <b>Allow new users to sign up</b> y guarda.',L('Abrir ajustes de acceso',dash('auth/providers'))],
 ['Probar','Comprueba la base y el almacenamiento.']]},
texto:{n:'IA de textos (OpenAI)',para:'Escribe cuentos, títulos y descripciones.',why:'Es quien crea el texto de tus libros. La API se paga aparte de ChatGPT.',signup:'https://platform.openai.com/signup',test:true,steps:()=>[
 ['Crear cuenta','Es la cuenta de desarrolladores de OpenAI.',L('Abrir OpenAI','https://platform.openai.com/signup')],
 ['Cargar saldo (cuesta dinero)','Empieza con lo mínimo y deja la recarga automática <b>apagada</b>. Cada prueba gasta saldo.',L('Abrir facturación','https://platform.openai.com/settings/organization/billing/overview')],
 ['Crear tu API key','Toca <b>Create new secret key</b> y cópiala. Solo se muestra una vez. <b>No la pegues en esta app ni en GitHub.</b>',L('Abrir mis API keys','https://platform.openai.com/api-keys')],
 ['Guardarla en la caja segura','En Supabase añade estos nombres exactos:<br><b>OPENAI_API_KEY</b> = tu clave<br><b>OWNER_EMAIL</b> = el correo del usuario que creaste<br>Luego toca <b>Save</b>.',L('Abrir secretos',dash('functions/secrets'))],
 ['Instalar la función','1. Toca COPIAR. 2. Elige <b>Deploy a new function → Via Editor</b>. 3. Borra el ejemplo y pega. 4. Nombre exacto: <b>editorial-ia</b>. 5. Toca <b>Deploy</b>. 6. En los ajustes de la función, apaga <b>Verify JWT with legacy secret</b> y guarda (la función ya comprueba tu usuario).',L('Abrir funciones',dash('functions')),'fn'],
 ['Entrar con tu usuario','El correo y la contraseña que creaste en Supabase. La contraseña no se guarda.',null,'login'],
 ['Probar texto','Genera dos frases de verdad (gasta un poco de saldo).']]},
imagen:{n:'IA de imágenes (OpenAI)',para:'Dibuja las páginas para colorear.',why:'Usa la misma cuenta, clave y función que los textos.',signup:'https://platform.openai.com/signup',test:true,steps:()=>[
 ['Terminar la IA de textos','Completa primero ese asistente: aquí no hay nada nuevo que copiar.'],
 ['Revisar acceso a imágenes','OpenAI puede pedir verificar tu organización antes de generar imágenes. Si la prueba lo indica, hazlo aquí.',L('Abrir organización','https://platform.openai.com/settings/organization/general')],
 ['Generar ilustración de prueba','Toca PROBAR CONEXIÓN. Puede tardar un minuto y gasta saldo.']]},
kdp:{n:'Amazon KDP',para:'Donde se venden tus libros.',why:'La publicación es asistida: tú revisas y tocas Publicar en Amazon.',signup:'https://kdp.amazon.com/',test:false,steps:()=>[
 ['Crear cuenta o iniciar sesión','Completa tus datos de autor, pago e impuestos.',L('Abrir KDP','https://kdp.amazon.com/')],
 ['Conocer el panel','Aquí se crean los títulos. No crees uno de prueba: KDP limita los títulos nuevos por semana.',L('Abrir mi estantería','https://kdp.amazon.com/bookshelf')],
 ['Consultar requisitos','Revisa tamaño, márgenes, sangrado y portada.',L('Abrir ayuda de KDP','https://kdp.amazon.com/help')],
 ['Declarar el uso de IA','Al publicar, KDP pregunta si el texto o las imágenes se generaron con IA. Responde con la verdad.',L('Normas de contenido','https://kdp.amazon.com/help/topic/G200672390')],
 ['Preparar archivos','Necesitarás un PDF interior y un PDF de portada. La app los creará en una etapa posterior.']]}
};

const nDone=id=>SV[id].steps().filter((_,i)=>S.done[id+i]).length;
const total=()=>Object.keys(SV).reduce((a,id)=>a+SV[id].steps().length,0);
const pct=()=>Math.round(100*Object.keys(SV).reduce((a,id)=>a+nDone(id),0)/total());
const badge=(ok,a='Conectado',b='No conectado')=>`<span class="${ok?'ok':'no'}">${ok?'✅ '+a:'⚪ '+b}</span>`;
const view=()=>location.hash.slice(1);

function home(){
 return `<a class="b" href="#libros">📚 MIS LIBROS</a><h1>Configurar mi negocio</h1>
 <div class="card"><b>Progreso: ${pct()}%</b><div class="bar"><i style="width:${pct()}%"></i></div>
 <p>GitHub: ${badge(S.ok.github)}<br>Base de datos: ${badge(S.ok.db,'Conectada','No conectada')}<br>IA de textos: ${badge(S.ok.texto,'Conectada','No conectada')}<br>IA de imágenes: ${badge(S.ok.imagen,'Conectada','No conectada')}<br>Almacenamiento: ${badge(S.ok.almacen)}<br>Amazon KDP: <span class="m">🕓 ${nDone('kdp')===SV.kdp.steps().length?'Preparado, publicación asistida':'Pendiente, publicación asistida'}</span></p><small>Sigue el orden de arriba abajo.</small></div>
 ${Object.entries(SV).map(([id,s])=>`<div class="card"><h2>${s.n}</h2><p>${s.para}</p><p class="m">Por qué: ${s.why}</p>
 <p>${s.test?badge(S.ok[id]):`<span class="m">🕓 Publicación asistida: ${nDone(id)===s.steps().length?'preparada':'pendiente'}</span>`} · ${nDone(id)}/${s.steps().length} pasos</p>
 <a class="b" href="#${id}">${s.test?'CONECTAR':'PREPARAR'}</a>
 <a class="b s" href="${s.signup}" target="_blank" rel="noopener">CREAR CUENTA</a>
 <button class="s" data-a="info" data-id="${id}">VER INSTRUCCIONES</button>
 ${s.test?`<button class="s" data-a="test" data-id="${id}">PROBAR CONEXIÓN</button><div id="r-${id}"></div>`:''}</div>`).join('')}
 <div class="card"><h2>📲 Instalar en tu iPhone</h2><ol><li>Abre tu enlace en Safari.</li><li>Toca Compartir.</li><li>Elige “Añadir a pantalla de inicio”.</li></ol></div>
 <small>La publicación en KDP la haces tú con los PDF.</small>`;
}
const field=(k,label,ph,type='text')=>`<label>${label}<input data-k="${k}" type="${type}" value="${esc(c()[k])}" placeholder="${ph}" autocapitalize="none" autocorrect="off" spellcheck="false"></label>`;
function extra(x){
 if(x==='gh')return field('user','Usuario de GitHub','tu-usuario')+field('repo','Nombre del repositorio','editorial')+'<button data-a="refresh">GUARDAR</button>';
 if(x==='link'&&repo())return `<a class="b s" target="_blank" rel="noopener" href="${esc(pagesUrl())}">ABRIR MI APP</a>`;
 if(x==='sb')return field('url','Project URL','https://xxxx.supabase.co','url')+field('key','Clave Publishable','sb_publishable_…')+'<button data-a="refresh">GUARDAR</button>';
 if(x==='sql'||x==='fn')return `<button data-a="copy" data-x="${x}">📋 COPIAR</button><pre id="p-${x}"></pre>`;
 if(x==='login')return S.ses?`<p class="ok">✅ Sesión iniciada: ${esc(S.ses.email)}</p><button class="s" data-a="logout">SALIR</button>`:
  `<input id="em" type="email" placeholder="Correo" autocomplete="username"><input id="pw" type="password" placeholder="Contraseña" autocomplete="current-password"><button data-a="login">ENTRAR</button><div id="r-login"></div>`;
 return '';
}
function wizard(id){
 const s=SV[id];
 return `<a class="b s" href="#">← Volver</a><h1>${s.n}</h1><p>${s.test?badge(S.ok[id]):''}</p>
 ${s.steps().map(([t,d,b,x],i)=>`<div class="card ${S.done[id+i]?'done':''}"><h2>Paso ${i+1}: ${t}</h2><p>${d}</p>
 ${b?`<a class="b" href="${esc(b.u)}" target="_blank" rel="noopener">${b.t}</a>`:''}${extra(x)}
 <button class="s" data-a="done" data-id="${id}" data-i="${i}">${S.done[id+i]?'✅ Completado (tocar para desmarcar)':'Marcar: ya lo hice'}</button></div>`).join('')}
 ${s.test?`<div class="card"><button data-a="test" data-id="${id}">PROBAR CONEXIÓN</button><div id="r-${id}"></div></div>`:''}`;
}
function render(){
 const y=scrollY,v=view();
 if(v.startsWith('libro')){pantalla(v).then(()=>scrollTo(0,y)).catch(e=>{$('#app').textContent='Error: '+e.message});return}
 $('#app').innerHTML=SV[v]?wizard(v):home();
 scrollTo(0,y);
}

const pagesUrl=()=>{const u=c().user.toLowerCase(),r=c().repo;return r.toLowerCase()===u+'.github.io'?`https://${u}.github.io/`:`https://${u}.github.io/${r}/`};
class Fallo extends Error{constructor(que,porque,como,ir){super(que);Object.assign(this,{porque,como,ir})}}
async function req(url,opt={}){
 const a=new AbortController(),t=setTimeout(()=>a.abort(),150000);
 try{const r=await fetch(url,{...opt,signal:a.signal,cache:'no-store'});let d=null;try{d=await r.json()}catch(e){}return{r,d}}
 catch(e){throw new Fallo('No hubo respuesta.','Sin internet, dirección mal escrita o el servicio aún no está instalado.','Revisa tu conexión y el paso anterior.')}
 finally{clearTimeout(t)}
}
function needSb(){
 if(!c().url||!c().key)throw new Fallo('Falta conectar Supabase.','No has guardado la URL y la clave Publishable.','Completa el paso 3 de Base de datos.','db');
}
async function token(){
 if(!S.ses)throw new Fallo('No has iniciado sesión.','La IA solo responde a tu usuario.','Completa el paso 6 de IA de textos.','texto');
 if(Date.now()>S.ses.exp-60000){
  const{r,d}=await req(c().url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:c().key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:S.ses.refresh})});
  if(!r.ok){S.ses=null;save();throw new Fallo('Tu sesión venció.','Pasó mucho tiempo.','Vuelve a entrar en el paso 6.','texto')}
  setSes(d);
 }
 return S.ses.access;
}
function setSes(d){S.ses={access:d.access_token,refresh:d.refresh_token,exp:Date.now()+d.expires_in*1000,email:d.user.email};save()}

const TEST={
 async github(){
  if(!repo())throw new Fallo('Faltan tu usuario o repositorio.','No se han guardado.','Completa el paso 3.','github');
  const{r}=await req(`https://api.github.com/repos/${encodeURIComponent(c().user)}/${encodeURIComponent(c().repo)}`);
  if(r.status===404)throw new Fallo('GitHub no encuentra el repositorio.','El nombre está mal escrito o es privado.','Corrige el paso 3 y comprueba que sea Public.','github');
  if(!r.ok)throw new Fallo('GitHub rechazó la consulta.','Demasiados intentos seguidos (código '+r.status+').','Espera unos minutos y vuelve a tocar PROBAR CONEXIÓN.');
  const p=await req(pagesUrl()+'manifest.webmanifest?t='+Date.now());
  if(!p.r.ok||p.d?.short_name!=='Editorial')throw new Fallo('El repositorio existe, pero la app aún no está publicada.','Faltan archivos, Pages no está activado o todavía está publicando.','Revisa los pasos 4 y 5 y espera unos minutos.','github');
  return 'Tu app está publicada.';
 },
 async db(){
  needSb();
  const{r,d}=await req(c().url+'/rest/v1/rpc/estado_editorial',{method:'POST',headers:{apikey:c().key,'Content-Type':'application/json'},body:'{}'});
  S.ok.almacen=!!(r.ok&&d?.almacen);
  if(r.status===401||r.status===403)throw new Fallo('Supabase rechazó la clave.','Está incompleta o es de otro proyecto.','Copia otra vez la clave Publishable en el paso 3.','db');
  if(r.status===404)throw new Fallo('La base todavía no está preparada.','El texto del paso 4 no se ejecutó.','Toca COPIAR, pégalo en el editor SQL y toca Run.','db');
  if(!r.ok||!d?.tabla||!d?.almacen)throw new Fallo('La preparación está incompleta.','El paso 4 terminó con error (código '+r.status+').','Vuelve a ejecutar el paso 4.','db');
  return 'Base de datos y almacenamiento conectados.';
 },
 async texto(){return ia('texto')},
 async imagen(){return ia('imagen')}
};
async function ia(tipo){
 needSb();const t=await token();
 const{r,d}=await req(c().url+'/functions/v1/editorial-ia',{method:'POST',headers:{apikey:c().key,Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({tipo})});
 if(r.ok&&d?.texto)return 'La IA escribió: '+d.texto;
 if(r.ok&&d?.imagen)return {img:d.imagen};
 const e=d?.error;
 if(r.status===404)throw new Fallo('No encuentro la función.','No se instaló o tiene otro nombre.','En el paso 5 instálala con el nombre editorial-ia.','texto');
 if(e==='falta_clave'||e==='falta_owner')throw new Fallo('Falta un secreto.','OPENAI_API_KEY u OWNER_EMAIL no está guardado.','Revisa el paso 4: los nombres deben ser exactos.','texto');
 if(e==='no_autorizado')throw new Fallo('Usuario no autorizado.','Tu correo no coincide con OWNER_EMAIL.','Corrige el secreto en el paso 4 o entra con el otro correo.','texto');
 if(e==='openai')throw new Fallo('OpenAI rechazó la solicitud.','Mensaje original: '+(d.detalle||'sin detalle'),'Revisa saldo, clave y verificación de la organización. Si habla del modelo, envíame una captura.',tipo);
 throw new Fallo('La función falló (código '+r.status+').',d?.detalle||d?.message||'Respuesta inesperada.','Envíame una captura de este mensaje.',tipo);
}
async function runTest(id,btn){
 const box=()=>$('#r-'+id);btn.disabled=true;box().innerHTML='<p>⏳ Probando…</p>';
 try{const res=await TEST[id]();S.ok[id]=true;save();render();
  box().innerHTML=res.img?`<p class="ok">✅ Ilustración generada</p><img class="test" alt="Ilustración de prueba" src="data:image/png;base64,${res.img}">`:`<p class="ok">✅ ${esc(res)}</p>`;
 }catch(e){S.ok[id]=false;save();render();
  box().innerHTML=`<p class="no">❌ Qué ocurrió: ${esc(e.message)}</p><p><b>Posible causa:</b> ${esc(e.porque||'Error inesperado.')}</p><p><b>Cómo solucionarlo:</b> ${esc(e.como||'Envíame una captura.')}</p>${e.ir&&e.ir!==view()?`<a class="b" href="#${e.ir}">IR A ARREGLARLO</a>`:`<p class="m">Después toca PROBAR CONEXIÓN.</p>`}`;
 }
}
async function copy(x,btn){
 const t=x==='sql'?SQL:FN;
 try{await navigator.clipboard.writeText(t);btn.textContent='✅ Copiado. Ahora pégalo'}
 catch(e){const p=$('#p-'+x);p.textContent=t;p.style.cssText='display:block;overflow:auto;max-height:240px;font-size:12px';btn.textContent='Mantén pulsado el texto y cópialo todo'}
}
function setKey(k,v){
 v=v.trim();
 if(k==='url'&&v){const m=v.match(/https:\/\/[a-z0-9]+\.supabase\.co/);if(m)v=m[0]}
 if(k==='key'){let admin=v.startsWith('sb_secret_')||v.startsWith('sk-');try{admin=admin||JSON.parse(atob(v.split('.')[1])).role==='service_role'}catch(e){}
  if(admin){alert('Esa es una clave SECRETA. No se guardó. Copia la clave Publishable.');return false}}
 if(c()[k]!==v){c()[k]=v;if(k==='url'||k==='key'){S.ses=null;S.ok.db=S.ok.texto=S.ok.imagen=S.ok.almacen=false}else S.ok.github=false;save()}
 return true;
}
document.addEventListener('input',e=>{const k=e.target.dataset?.k;if(k&&k!=='key')setKey(k,e.target.value)});
document.addEventListener('change',e=>{const k=e.target.dataset?.k;if(k&&!setKey(k,e.target.value))e.target.value=''});

function show(h){const d=$('#dlg');d.innerHTML=h+'<button data-a="close">Entendido</button>';d.showModal();d.scrollTop=0}
function help(){
 const v=view(),s=SV[v];
 if(v.startsWith('libro'))return show('<h2>Crear un libro</h2><ol><li>La primera vez, haz “Actualizar para crear libros”.</li><li>Escribe la idea y toca CREAR HISTORIA.</li><li>Dibuja, revisa y aprueba cada página.</li><li>Dibuja la portada.</li><li>Crea los dos PDF y guárdalos en Archivos.</li></ol>');
 if(!s){const next=Object.keys(SV).find(id=>nDone(id)<SV[id].steps().length||(SV[id].test&&!S.ok[id]));
  return show(next?`<h2>Tu siguiente paso</h2><p>Abre <b>${SV[next].n}</b> y sigue los pasos en orden.</p><a class="b s" href="#${next}" data-a="close">IR AHORA</a>`:'<h2>Todo listo</h2><p>La configuración está completa.</p>')}
 const st=s.steps(),i=st.findIndex((_,i)=>!S.done[v+i]);
 if(i<0)return show(`<h2>${s.n}</h2><p>${s.test&&!S.ok[v]?'Marcaste todos los pasos, pero falta que la prueba salga bien. Toca PROBAR CONEXIÓN al final.':'Este asistente está completo. Vuelve a la pantalla principal.'}</p>`);
 const[t,d,b]=st[i];
 show(`<h2>Estás en el paso ${i+1}: ${t}</h2><p>${d}</p>${b?`<a class="b" target="_blank" rel="noopener" href="${esc(b.u)}">${b.t}</a>`:''}<p class="m">Cuando termines, vuelve aquí y toca “Marcar: ya lo hice”.</p>`);
}
$('#helpBtn').onclick=help;
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-a]');if(!el)return;const{a,id,i,x}=el.dataset;
 if(a==='close')$('#dlg').close();
 if(a==='info')show(`<h2>${SV[id].n}</h2><ol>${SV[id].steps().map(s=>`<li><b>${s[0]}.</b> ${s[1]}</li>`).join('')}</ol>`);
 if(a==='done'){S.done[id+i]=!S.done[id+i];save();render()}
 if(a==='refresh'){save();render()}
 if(a==='copy')copy(x,el);
 if(a==='test')runTest(id,el);
 if(a==='logout'){S.ses=null;S.ok.texto=S.ok.imagen=false;save();render()}
 if(a==='login'){const box=$('#r-login');
  try{needSb();box.textContent='⏳ Entrando…';
   const{r,d}=await req(c().url+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:c().key,'Content-Type':'application/json'},body:JSON.stringify({email:$('#em').value.trim(),password:$('#pw').value})});
   if(!r.ok)throw new Fallo('No pude entrar.','Correo o contraseña incorrectos, o el usuario no está confirmado.','Revisa el usuario en el paso 5 de Base de datos.');
   setSes(d);render();
  }catch(err){box.innerHTML=`<p class="no">❌ ${esc(err.message)}</p><p>${esc(err.porque)} ${esc(err.como)}</p>`}
 }
});
addEventListener('load',()=>{if(view().startsWith('libro'))render()});
addEventListener('hashchange',()=>{if($('#dlg').open)$('#dlg').close();render();scrollTo(0,0)});
if(!view().startsWith('libro'))render();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
