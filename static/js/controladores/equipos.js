/* CONTROLADOR: gestiona los eventos de la vista y consulta el modelo. */
const $ = id => document.getElementById(id);
const equipoModelo=BitaSys.equipos;
let equipos=equipoModelo.todos();
const laboratoriosIniciales=['Laboratorio 1','Laboratorio 2','Laboratorio 3','Laboratorio de Redes'];
const listaLaboratorios=()=>[...new Set([...laboratoriosIniciales,...BitaSys.laboratorios.todos().map(l=>l.nombre),...equipos.map(e=>e.laboratorio)])].sort();
function actualizarOpciones(){
 const filtro=$('filtroLab'),selector=$('laboratorio'),anteriorFiltro=filtro.value,anteriorSeleccion=selector.value;
 filtro.replaceChildren(new Option('Todos los laboratorios',''));selector.replaceChildren(new Option('Selecciona un laboratorio',''));
 listaLaboratorios().forEach(l=>{filtro.add(new Option(l,l));selector.add(new Option(l,l));});
 filtro.value=anteriorFiltro;selector.value=anteriorSeleccion;
}
function mensaje(texto){$('mensaje').textContent=texto;}
function guardarDatos(){equipoModelo.guardar(equipos);}
function render(){
 const texto=$('busqueda').value.trim().toLowerCase(),lab=$('filtroLab').value,cuerpo=$('cuerpoTabla');cuerpo.replaceChildren();
 const visibles=equipos.filter(e=>(!lab||e.laboratorio===lab)&&[e.id,e.nombre,e.laboratorio,e.estado].join(' ').toLowerCase().includes(texto));
 for(const e of visibles){
  const tr=document.createElement('tr');
  for(const valor of [e.id,e.nombre,e.laboratorio]){const td=document.createElement('td');td.textContent=String(valor);tr.append(td);}
  const estado=document.createElement('td'),chip=document.createElement('span');chip.textContent=e.estado;chip.className='estado '+ (e.estado==='Fuera de servicio'?'fuera':e.estado==='Mantenimiento'?'mantenimiento':e.estado==='Ocupado'?'ocupado':'');estado.append(chip);tr.append(estado);
  const acciones=document.createElement('td'),grupo=document.createElement('div');grupo.className='acciones';
  const edit=document.createElement('button');edit.textContent='Editar';edit.addEventListener('click',()=>editar(e.id));
  const borrar=document.createElement('button');borrar.className='borrar';borrar.textContent='Eliminar';borrar.addEventListener('click',()=>eliminar(e.id));
  grupo.append(edit,borrar);acciones.append(grupo);tr.append(acciones);cuerpo.append(tr);
 }
 $('sinDatos').hidden=visibles.length>0;$('contador').textContent=`(${visibles.length} de ${equipos.length})`;
}
function editar(id){const e=equipos.find(e=>e.id===id);if(!e)return;$('idEquipo').value=e.id;$('nombreEquipo').value=e.nombre;$('laboratorio').value=e.laboratorio;$('estado').value=e.estado;$('tituloFormulario').textContent='Editar equipo';$('guardar').textContent='Guardar cambios';$('nombreEquipo').focus();mensaje('Editando: '+e.nombre);}
function limpiar(){ $('formEquipo').reset();$('idEquipo').value='';$('tituloFormulario').textContent='Registrar equipo';$('guardar').textContent='Guardar equipo';mensaje(''); }
function eliminar(id){const e=equipos.find(e=>e.id===id);if(!e||!confirm('¿Eliminar el equipo '+e.nombre+'?'))return;equipos=equipos.filter(x=>x.id!==id);guardarDatos();if(String(id)===$('idEquipo').value)limpiar();actualizarOpciones();render();mensaje('Equipo eliminado.');}
$('formEquipo').addEventListener('submit',evento=>{evento.preventDefault();const nombre=$('nombreEquipo').value.trim(),lab=$('laboratorio').value,estado=$('estado').value,id=$('idEquipo').value;
 if(!nombre||!lab){mensaje('Completa el nombre y el laboratorio.');return;}
 if(equipos.some(e=>e.nombre.toLowerCase()===nombre.toLowerCase()&&e.laboratorio===lab&&String(e.id)!==id)){mensaje('Ya existe ese equipo en el laboratorio.');return;}
 if(id){const e=equipos.find(e=>String(e.id)===id);if(e)Object.assign(e,{nombre,laboratorio:lab,estado});}else equipos.push({id:Math.max(0,...equipos.map(e=>e.id))+1,nombre,laboratorio:lab,estado});
 guardarDatos();limpiar();actualizarOpciones();render();mensaje('Equipo guardado correctamente.');
});
$('limpiar').addEventListener('click',limpiar);$('busqueda').addEventListener('input',render);$('filtroLab').addEventListener('change',render);
actualizarOpciones();render();
