/* Controlador del acceso de alumnos: validaciones, consulta del modelo y navegación real. */
const entrada = document.getElementById('txtMatricula');
const aviso = document.getElementById('lblMensaje');
function mostrar(texto, color='var(--color-error)'){aviso.textContent=texto;aviso.style.color=color;}
function validar(){const m=entrada.value.trim();if(!/^\d{10}$/.test(m)){mostrar('La matrícula debe contener exactamente 10 dígitos.');entrada.focus();return null;}return m;}
function entrar(){const m=validar();if(!m)return;const alumno=BitaSys.usuarios.buscar(m);
 if(!alumno){mostrar('Matrícula no encontrada. Primero debes registrarte.');return;}
 if(alumno.activo===false){mostrar('Cuenta inactiva. Contacta al administrador.');return;}
 BitaSys.sesion.iniciar(alumno);mostrar('¡Acceso correcto!','var(--color-exito)');window.location.href='../index.html';
}
document.getElementById('btnEntrar').addEventListener('click',entrar);
entrada.addEventListener('keydown',e=>{if(e.key==='Enter')entrar();});
document.getElementById('btnRegistrar').addEventListener('click',()=>{const m=validar();if(!m)return;
 const usuario=BitaSys.usuarios.buscar(m);
 if(usuario){mostrar(usuario.activo===false?'Esta matrícula está inactiva.':'La matrícula ya existe. Usa Entrar.');return;}
 location.href='registro-alumno.html?matricula='+encodeURIComponent(m);
});
document.getElementById('btnVisitar').addEventListener('click',()=>{BitaSys.sesion.iniciar({nombre:'Invitado',rol:'OBSERVADOR',matricula:'INVITADO'});location.href='../index.html';});
