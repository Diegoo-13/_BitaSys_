/* MODELO MVC del navegador: los datos provienen de Flask/SQL Server, no localStorage.
 * Conserva la API BitaSys del prototipo original para reutilizar las vistas.
 * El servidor es la autoridad: comprueba roles y valida todas las escrituras. */
(() => {
 'use strict';
 const cache={};
 let usuario=null,csrf='',cola=Promise.resolve();
 const copia=x=>JSON.parse(JSON.stringify(x));
 function ventanaRestringido(texto){
   if(document.getElementById('ventanaRestringido'))return;
   const f=document.createElement('div');f.id='ventanaRestringido';
   f.style.cssText='position:fixed;inset:0;z-index:100000;background:rgba(21,59,94,.55);display:flex;align-items:center;justify-content:center;padding:18px;font-family:Arial,sans-serif';
   const c=document.createElement('div');c.setAttribute('role','alertdialog');c.setAttribute('aria-modal','true');
   c.style.cssText='background:#fff;border-radius:14px;box-shadow:0 12px 40px #0004;max-width:420px;width:100%;padding:28px 24px;text-align:center';
   const i=document.createElement('div');i.textContent='\u{1F512}';i.style.fontSize='42px';
   const t=document.createElement('h2');t.textContent='Acceso restringido';t.style.cssText='margin:10px 0 8px;color:#153b5e;font-size:22px';
   const p=document.createElement('p');p.textContent=texto;p.style.cssText='margin:0 0 20px;color:#425668;line-height:1.5';
   const b=document.createElement('button');b.type='button';b.textContent='Entendido';
   b.style.cssText='background:#234b70;color:#fff;border:0;border-radius:7px;padding:11px 26px;font-weight:700;font-size:15px;cursor:pointer';
   b.onclick=()=>f.remove();c.append(i,t,p,b);f.append(c);document.body.append(f);b.focus();
 }
 // Modo lectura (observador en todo el sistema; alumno en horarios y bitácora): aviso visible y controles de escritura desactivados (el servidor igual rechaza toda escritura).
 const SELECTOR_ESCRITURA='#editar,#eliminar,#guardar,#cancelar,#btnEditar,#btnEliminar,#btnGuardar,#btnEntrada,#btnSalida,'+
   '#eliminarHorario,#confirmarEliminar,#btnConfirmarEliminar,#archivoExcel,#reserva button,#reserva input,#reserva select,'+
   '#formSoftware button,#formEquipo button,#formNuevo button';
 const TEXTO_ESCRITURA=/^(guardar|agregar|nuevo|eliminar|editar|importar|registrar|reservar|apartar|cancelar|confirmar|entrada|salida)/i;
 function modoLectura(aviso){
   const aplicar=()=>{
     document.querySelectorAll(SELECTOR_ESCRITURA).forEach(el=>{el.disabled=true;el.title='Solo lectura';});
     document.querySelectorAll('label.boton-archivo').forEach(l=>{l.style.opacity='.45';l.style.pointerEvents='none';l.title='Solo lectura';});
     document.querySelectorAll('button').forEach(b=>{
       const t=b.textContent.replace(/[^\p{L}\s]/gu,'').trim();
       if(TEXTO_ESCRITURA.test(t)&&!b.closest('nav')&&b.id!=='salir'&&b.id!=='regresar'){b.disabled=true;b.title='Solo lectura';}
     });
   };
   const iniciar=()=>{
     if(!document.getElementById('bannerObservador')){
       const b=document.createElement('div');b.id='bannerObservador';b.setAttribute('role','status');
       b.textContent=aviso;
       b.style.cssText='background:#fff3cd;color:#664d03;border-bottom:1px solid #ffe69c;padding:8px 14px;font:600 13px Arial,sans-serif;text-align:center';
       document.body.prepend(b);
     }
     aplicar();
     new MutationObserver(aplicar).observe(document.body,{childList:true,subtree:true});
   };
   if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar);else iniciar();
 }
 const esObservador=()=>!!usuario&&usuario.rol==='OBSERVADOR';
 const solicitar=async (ruta,opciones={})=>{
   if(esObservador()&&String(opciones.method||'GET').toUpperCase()!=='GET')
     throw Error('Modo observador: solo lectura, no se puede registrar ni modificar nada.');
   const respuesta=await fetch(ruta,{credentials:'same-origin',...opciones,
     headers:{'Content-Type':'application/json','X-CSRFToken':csrf,...(opciones.headers||{})}});
   if(respuesta.status===401){location.href='/login?next='+encodeURIComponent(location.pathname);throw Error('Inicia sesión.');}
   const json=await respuesta.json().catch(()=>({}));
   if(respuesta.status===403){
     const e403=Error(json.error||'No tienes permiso para realizar esta acción.');e403.restringido=true;
     ventanaRestringido(e403.message);throw e403;
   }
   if(!respuesta.ok)throw Error(json.error||'Error del servidor ('+respuesta.status+').');
   return json;
 };
 function avisoError(error){
   console.error('[BitaSys]',error);
   if(error.restringido)return; // ya se mostró la ventana de acceso restringido
   let cont=document.getElementById('avisoServidor');
   if(!cont){cont=document.createElement('div');cont.id='avisoServidor';cont.setAttribute('role','alert');
     cont.style.cssText='position:fixed;bottom:16px;left:16px;right:16px;z-index:99999;background:#9a1a31;color:white;padding:15px 20px;box-shadow:0 4px 18px #0005;border-radius:10px;font-family:Arial,sans-serif';document.body.append(cont);}
   cont.textContent=esObservador()?error.message:
     'No se guardaron los cambios en la base de datos: '+error.message+' Actualiza la página para recuperar los datos correctos.';
 }
 const lista=(clave)=>({
   todos:()=>copia(cache[clave]||[]),
   guardar:items=>{cache[clave]=copia(items);encolar(clave);return true;},
   agregar:obj=>{const arr=copia(cache[clave]||[]);arr.push(copia(obj));cache[clave]=arr;encolar(clave);return obj;},
   eliminar:fn=>{cache[clave]=(cache[clave]||[]).filter(x=>!fn(x));encolar(clave);return copia(cache[clave]);}
 });
 const encolar=clave=>{
   const contenido=copia(cache[clave]||[]);
   // Todas las escrituras se ordenan para evitar carreras entre formularios.
   cola=cola.catch(()=>{}).then(async()=>{
      try{
        const r=await solicitar('/api/colecciones/'+clave,{method:'PUT',body:JSON.stringify({items:contenido}),keepalive:true});
        return r;
      }catch(e){avisoError(e);throw e;}
   });
   return cola;
 };
 const usuarios=lista('usuarios');
 usuarios.buscar=matricula=>usuarios.todos().find(u=>String(u.matricula)===String(matricula));
 usuarios.registrar=persona=>{
   if(usuarios.buscar(persona.matricula))return false;
   usuarios.agregar({...persona,activo:true,apellido:persona.apellido||persona.apellidoPaterno||''});
   return true;
 };
 const sesion={
   actual:()=>usuario?copia(usuario):null,
   iniciar:()=>{location.href='/login';return false;},
   cerrar:()=>{const form=document.createElement('form');form.method='post';form.action='/logout';
     const i=document.createElement('input');i.type='hidden';i.name='csrf_token';i.value=csrf;form.append(i);document.body.append(form);form.submit();}
 };
 const modelo={usuarios,sesion,alumnos:lista('alumnos'),laboratorios:lista('laboratorios'),
    equipos:lista('equipos'),software:lista('software'),horarios:lista('horarios'),
    sesiones:lista('sesiones'),bitacora:lista('bitacora'),
    leer:clave=>copia(cache[clave]||[]),guardar:(clave,v)=>{cache[clave]=copia(v);encolar(clave);return true;},
    api:solicitar,pendientes:()=>cola,usuarioActual:()=>usuario?copia(usuario):null,
    async iniciar(){const r=await solicitar('/api/bootstrap');
      Object.assign(cache,r.colecciones,{alumnos:r.colecciones.usuarios.filter(u=>u.rol==='ALUMNO')});
      usuario=r.usuario;csrf=r.csrf;
      if(esObservador())modoLectura('Modo observador · solo lectura: puedes consultar la información, pero no registrar ni modificar.');
      else if(usuario&&usuario.rol==='ALUMNO'&&/\/(horarios|bitacora)\.html$/.test(location.pathname))
        modoLectura('Solo lectura: esta sección la modifica personal autorizado (docentes y administradores).');
      return r;},
    async actualizar(){await cola.catch(()=>{});return this.iniciar();}
 };
 Object.freeze(modelo);
 window.BitaSys=modelo;
})();
