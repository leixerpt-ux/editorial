/* Vista del libro abierto: portada, páginas tal como se imprimen y contraportada */
let hoja=0,libroVisto='';
function vistaLibro(b,imgs,pic){
 if(libroVisto!==b.id){libroVisto=b.id;hoja=0}
 const n=b.paginas.length,total=n+3;hoja=Math.max(0,Math.min(hoja,total-1)); // portada, título, páginas, contraportada
 const txt=p=>Object.values(p.texto).map(t=>`<p data-nt>${esc(t)}</p>`).join('');
 let vista,editor='',nombrePag;
 if(hoja===0){nombrePag='Portada';vista=`<div class="cerrado">${pic(imgs[0])||tapaDibujada(b)}${imgs[0]?`<b data-nt>${esc(b.titulo)}</b>`:''}</div>`;
  editor=`${campo('titulo','Título',b.titulo,1)}<button class="s" data-p="etapa" data-t="dibujos">Cambiar la portada</button>`}
 else if(hoja===total-1){nombrePag='Contraportada';vista=`<div class="cerrado contra"><p data-nt>${esc(b.descripcion||'')}</p><i></i></div>`;editor=campo('descripcion','Descripción',b.descripcion,5)}
 else{const i=hoja-2,p=b.paginas[i];
  nombrePag=hoja===1?'Página de título':'Página '+hoja+' de '+(n+1);
  const derecha=hoja===1?`<div class="centro" data-nt><h3>${esc(b.titulo)}</h3><p>${esc(b.subtitulo||'')}</p><p>${esc(S.autor||'')}</p></div>`
   :`<div class="texto">${txt(p)}</div>${pic(imgs[i+1])||'<div class="hueco">Sin dibujo todavía</div>'}`;
  vista=`<div class="abierto"><div class="pg izq"><small>Reverso en blanco</small></div><div class="pg der">${derecha}</div></div>`;
  editor=hoja===1?campo('subtitulo','Subtítulo',b.subtitulo,1)
   :`${Object.entries(p.texto).map(([k,t])=>campo('texto',esc(k),t,3,`data-i="${i}" data-k="${esc(k)}"`)).join('')}<button class="s" data-p="etapa" data-t="dibujos">Ir a su dibujo</button>`}
 return`<div class="mesa" data-hojas="${total}">${vista}</div>
 <div class="paso"><button class="s" data-p="hoja" data-n="-1" aria-label="Anterior" ${hoja?'':'disabled'}>‹</button><span>${nombrePag}</span><button class="s" data-p="hoja" data-n="1" aria-label="Siguiente" ${hoja<total-1?'':'disabled'}>›</button></div>
 <div class="card">${editor}</div>`;
}
async function pasarHoja(d){await cola;hoja+=d;await render();$('.mesa')?.classList.add(d>0?'gira':'vuelve')}
document.addEventListener('click',e=>{const el=e.target.closest('[data-p=hoja]');if(el&&!el.disabled)pasarHoja(+el.dataset.n)});
let toque=null;
document.addEventListener('touchstart',e=>{toque=e.target.closest('.mesa')?e.touches[0].clientX:null},{passive:true});
document.addEventListener('touchend',e=>{if(toque==null)return;const d=e.changedTouches[0].clientX-toque,m=$('.mesa');toque=null;
 const b=Math.abs(d)>50&&m?.parentElement.querySelector(`[data-p=hoja][data-n="${d<0?1:-1}"]`);if(b&&!b.disabled)pasarHoja(d<0?1:-1)},{passive:true});
