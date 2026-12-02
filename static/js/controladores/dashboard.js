/* CONTROLADOR: muestra tarjetas, administra navegación y vista previa. */
const secciones = {
  alumno: [
    ['Entrada y salida','Registrar el uso de un equipo en laboratorio.','vistas/sesiones.html','↗'],
    ['Acceso alumno','Entrar o registrarte usando tu matrícula.','vistas/acceso-alumno.html','♙'],
    ['Bitácora','Revisar el historial de registros.','vistas/bitacora.html','▣'],
    ['Reservas','Solicitar una reserva de laboratorio.','vistas/reservas.html','▤'],
    ['Horarios','Ver los horarios disponibles.','vistas/horarios.html','▦']
  ],
  admin: [
    ['Usuarios','Consultar y administrar cuentas registradas.','vistas/usuarios.html','♙'],
    ['Equipos','Alta, edición y estado de equipos.','vistas/equipos.html','▤'],
    ['Horarios','Consultar e importar bloqueos semanales.','vistas/horarios.html','▦'],
    ['Laboratorios','Gestionar el catálogo de laboratorios.','vistas/laboratorios.html','⌂'],
    ['Software','Asignar programas a laboratorios.','vistas/software.html','⌘'],
    ['Bitácora','Consultar y exportar movimientos.','vistas/bitacora.html','▣'],
    ['Reservas','Apartar laboratorios.','vistas/reservas.html','▦'],
    ['Reportes','Consultar reportes por día, semana y mes.','vistas/reportes.html','▣'],
    ['Nuevo usuario','Dar de alta un nuevo usuario.','vistas/registro-usuario.html','＋']
  ],
  observador: [
    ['Horarios','Consultar bloqueos de laboratorios (solo lectura).','vistas/horarios.html','▦'],
    ['Laboratorios','Ver el catálogo de laboratorios.','vistas/laboratorios.html','⌂'],
    ['Equipos','Consultar el catálogo de equipos.','vistas/equipos.html','▤'],
    ['Software','Ver qué software hay en cada laboratorio.','vistas/software.html','⌘'],
    ['Entrada / salida','Ver quién está usando los laboratorios.','vistas/sesiones.html','◷'],
    ['Reservas','Consultar los apartados de laboratorio.','vistas/reservas.html','▦'],
    ['Bitácora','Visualizar registros de uso.','vistas/bitacora.html','▣']
  ]
};
const tipos = {alumno:'ALUMNO',admin:'ADMINISTRADOR',observador:'OBSERVADOR'};
const sesionActual = BitaSys.sesion.actual();
function cambiarRol(rol) {
  if (!secciones[rol]) return;
  document.querySelectorAll('[data-rol]').forEach(b => b.classList.toggle('seleccionado',b.dataset.rol===rol));
  document.getElementById('lblRol').textContent=tipos[rol];
  document.getElementById('lblBienvenida').textContent=sesionActual && rol==='alumno' ? `Bienvenido, ${sesionActual.nombre}` : 'Bienvenido a BitaSys';
  const panel = document.getElementById('panelDinamico');
  panel.replaceChildren();
  secciones[rol].forEach(([titulo,descripcion,ruta,icono])=>{
    const tarjeta=document.createElement('article');tarjeta.className='tarjeta';
    const cuerpo=document.createElement('div');cuerpo.className='cuerpo';
    const marca=document.createElement('span');marca.className='simbolo';marca.textContent=icono;
    const h3=document.createElement('h3');h3.textContent=titulo;
    const p=document.createElement('p');p.textContent=descripcion;
    cuerpo.append(marca,h3,p);
    const accion=document.createElement('div');accion.className='accion';
    const enlace=document.createElement('a');enlace.href=ruta;enlace.textContent='Acceder →';
    accion.append(enlace);tarjeta.append(cuerpo,accion);panel.append(tarjeta);
  });
}
// El selector de roles de la antigua maqueta no otorga privilegios.
// El rol válido es el que devuelve Flask, en la sesión autenticada.
document.querySelectorAll('[data-rol]').forEach(btn => btn.disabled=true);
const panelRoles=document.querySelector('.roles');
if(panelRoles) panelRoles.hidden=true;
document.getElementById('salir').addEventListener('click',()=>BitaSys.sesion.cerrar());
const rolServidor=sesionActual?.rol||'ALUMNO';
cambiarRol(['ADMINISTRADOR','SUPERADMINISTRADOR'].includes(rolServidor)?'admin':
    rolServidor==='OBSERVADOR'?'observador':'alumno');
document.getElementById('lblRol').textContent=rolServidor;

// El observador solo ve en el menú lo que puede consultar.
if (rolServidor === 'OBSERVADOR') {
  const permitidas = ['index.html','horarios','laboratorios','equipos','software','sesiones','reservas','bitacora'];
  document.querySelectorAll('.menu a').forEach(a => {
    if (!permitidas.some(p => a.getAttribute('href').includes(p))) a.hidden = true;
  });
  const pie = document.querySelector('.pie');
  if (pie) pie.hidden = true;
}
