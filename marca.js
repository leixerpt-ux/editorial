/* Identidad: idioma de fechas, portadas ilustradas y bienvenida animada */
const LOC=S.lang==='en'?'en':'es';
const TINTAS=[['#1b2550','#ffd978'],['#f07c6c','#fff3d6'],['#8d8fe0','#fff3d6'],['#2f8f7c','#ffe29a']];
function tapaDibujada(b){
 const[f,l]=TINTAS[[...b.id].reduce((a,c)=>a+c.charCodeAt(0),0)%TINTAS.length];
 return`<span class="dibujada" style="background:${f};color:${l}"><svg viewBox="0 0 100 70" aria-hidden="true"><path fill="${l}" d="M68 12a15 15 0 1 0 14 24 19 19 0 0 1-14-24z"/><g fill="${l}"><circle cx="18" cy="16" r="1.6"/><circle cx="40" cy="8" r="1.1"/><circle cx="46" cy="30" r="1.4"/></g><path fill="#fff" opacity=".22" d="M0 58Q25 34 52 56T100 48V70H0z"/><path fill="#fff" opacity=".3" d="M0 66Q35 50 64 64T100 62V70H0z"/></svg><b data-nt>${esc(b.titulo)}</b></span>`;
}
(()=>{ // bienvenida: una vez por sesión, se salta con un toque
 let visto=true;try{visto=sessionStorage.getItem('edk_hola');sessionStorage.setItem('edk_hola','1')}catch(e){}
 if(visto||location.search)return;
 const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches||navigator.connection?.saveData||(navigator.hardwareConcurrency||4)<=2;
 const d=document.createElement('div');d.id='hola';d.className=quieto?'quieto':'';d.setAttribute('role','status');
 d.innerHTML=`<div class="cielo">${Array.from({length:quieto?0:14},(_,i)=>`<i style="left:${(i*37+9)%96}%;top:${(i*53+7)%90}%;animation-delay:${(i%7)*.18}s">✦</i>`).join('')}</div>
 <img src="icono.svg" alt="Editorial" width="72" height="72"><div class="libro3d"><div class="hojas"><span></span><span></span><span></span></div><div class="cubierta"></div></div>
 <p>${LOC==='en'?'Every great story begins with a blank page.':'Cada gran historia comienza con una página en blanco.'}</p><h2>${LOC==='en'?'Welcome to Editorial.':'Bienvenido a Editorial.'}</h2>`;
 const fin=()=>{d.classList.add('fuera');setTimeout(()=>d.remove(),350)};
 d.onclick=fin;document.body.append(d);setTimeout(fin,quieto?1200:2600);
})();
