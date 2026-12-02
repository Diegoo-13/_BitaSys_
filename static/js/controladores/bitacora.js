
        // Inicializar Iconos
        if (window.lucide) lucide.createIcons();

        // Datos iniciales de simulación
        let todosLosRegistros = BitaSys.bitacora.todos();
        const rolServidor=BitaSys.sesion.actual()?.rol||'OBSERVADOR';
        const puedeEditar=['ADMINISTRADOR','SUPERADMINISTRADOR'].includes(rolServidor);

        let registrosFiltrados = [...todosLosRegistros];

        // Configuración inicial de fechas
        function establecerFechasFiltro() {
            if (todosLosRegistros.length === 0) return;
            const fechas = todosLosRegistros.map(r => r.fechaRaw).sort();
            document.getElementById('dcFechaInicio').value = fechas[0];
            document.getElementById('dcFechaFin').value = fechas[fechas.length - 1];
        }

        // Escapar datos guardados por el usuario antes de insertarlos en la tabla.
        function escaparHTML(valor) {
            return String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
        }

        // Renderizado de la tabla con celdas editables
        function cargarTabla(datos) {
            const tbody = document.getElementById('cuerpoTabla');
            tbody.innerHTML = '';

            if (datos.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8" class="text-center py-6 text-gray-400">No se encontraron registros que coincidan con los filtros.</td></tr>`;
                document.getElementById('lblContador').innerText = "Total: 0 registros";
                return;
            }

            datos.forEach((r, idx) => {
                const tr = document.createElement('tr');
                tr.className = "hover:bg-blue-50/50 transition duration-150 border-b border-gray-200";
                
                tr.innerHTML = `
                    <td class="p-2 border-r border-gray-200 outline-none" contenteditable="${puedeEditar}" onblur="actualizarDato(${Number(r.id)}, 'fecha', this.innerText)">${escaparHTML(r.fecha)}</td>
                    <td class="p-2 border-r border-gray-200 font-medium text-gray-900 outline-none" contenteditable="${puedeEditar}" onblur="actualizarDato(${Number(r.id)}, 'nombre', this.innerText)">${escaparHTML(r.nombre)}</td>
                    <td class="p-2 border-r border-gray-200 text-center outline-none" contenteditable="${puedeEditar}" onblur="actualizarDato(${Number(r.id)}, 'grupo', this.innerText)">${escaparHTML(r.grupo)}</td>
                    <td class="p-2 border-r border-gray-200 outline-none" contenteditable="${puedeEditar}" onblur="actualizarDato(${Number(r.id)}, 'laboratorio', this.innerText)">${escaparHTML(r.laboratorio)}</td>
                    <td class="p-2 border-r border-gray-200 outline-none" contenteditable="${puedeEditar}" onblur="actualizarDato(${Number(r.id)}, 'practica', this.innerText)">${escaparHTML(r.practica)}</td>
                    <td class="p-2 border-r border-gray-200 text-center outline-none" contenteditable="${puedeEditar}" onblur="actualizarDato(${Number(r.id)}, 'horaEntrada', this.innerText)">${escaparHTML(r.horaEntrada)}</td>
                    <td class="p-2 border-r border-gray-200 text-center outline-none ${r.horaSalida === 'Aún dentro' ? 'text-amber-600 font-bold' : ''}" contenteditable="${puedeEditar}" onblur="actualizarDato(${Number(r.id)}, 'horaSalida', this.innerText)">${escaparHTML(r.horaSalida)}</td>
                    <td class="p-2 text-center font-mono outline-none" contenteditable="${puedeEditar}" onblur="actualizarDato(${Number(r.id)}, 'equipo', this.innerText)">${escaparHTML(r.equipo)}</td>
                `;
                tbody.appendChild(tr);
            });

            document.getElementById('lblContador').innerText = `Total: ${datos.length} registros`;
        }

        // Actualización de edición en celda
        function actualizarDato(id, campo, valor) {
            if (!puedeEditar) return;
            const reg = todosLosRegistros.find(r => r.id === id);
            if (reg) {
                reg[campo] = valor.trim();
                if (campo === 'fecha' && /^\d{2}\/\d{2}\/\d{4}$/.test(reg[campo])) {
                    const [d,m,a] = reg[campo].split('/');
                    reg.fechaRaw = `${a}-${m}-${d}`;
                }
                BitaSys.bitacora.guardar(todosLosRegistros);
            }
        }

        // Lógica de filtrado
        function aplicarFiltros() {
            const fInicio = document.getElementById('dcFechaInicio').value;
            const fFin = document.getElementById('dcFechaFin').value;
            const carrera = document.getElementById('cmbFiltroCarrera').value;
            const cuatrimestre = document.getElementById('cmbFiltroCuatrimestre').value;
            const busqueda = document.getElementById('txtBusqueda').value.toLowerCase().trim();

            if (fInicio && fFin && fInicio > fFin) {
                alert("La fecha de inicio no puede ser posterior a la fecha fin");
                return;
            }

            registrosFiltrados = todosLosRegistros.filter(r => {
                // Filtro Fecha
                if (fInicio && r.fechaRaw < fInicio) return false;
                if (fFin && r.fechaRaw > fFin) return false;

                // Filtro Carrera
                if (carrera !== "Todas las carreras" && r.carrera !== carrera) return false;

                // Filtro Cuatrimestre
                if (cuatrimestre !== "Todos los cuatrimestres" && r.cuatrimestre !== cuatrimestre) return false;

                // Búsqueda Texto
                if (busqueda && !r.nombre.toLowerCase().includes(busqueda)) return false;

                return true;
            });

            cargarTabla(registrosFiltrados);
        }

        // Limpiar Filtros
        function limpiarFiltros() {
            document.getElementById('cmbFiltroCarrera').value = "Todas las carreras";
            document.getElementById('cmbFiltroCuatrimestre').value = "Todos los cuatrimestres";
            document.getElementById('txtBusqueda').value = "";
            establecerFechasFiltro();
            registrosFiltrados = [...todosLosRegistros];
            cargarTabla(registrosFiltrados);
        }

        // Refrescar Datos
        function refrescarDatos() {
            registrosFiltrados = [...todosLosRegistros];
            cargarTabla(registrosFiltrados);
            alert("Datos actualizados correctamente");
        }

        // Simulación de Cambio de Rol
        function cambiarRol() {
            const rol = document.getElementById('userRole').value;
            const lbl = document.getElementById('lblUsuario');
            lbl.innerText = rol === 'SUPERADMINISTRADOR' ? 'Administrador: Carlos Rodríguez' : 'Operador: Ana Gómez';
        }

        // Modal Nuevo Registro
        function abrirModalNuevoRegistro() {
            document.getElementById('modalNuevo').classList.remove('hidden');
            document.getElementById('modalNuevo').classList.add('flex');
        }

        function cerrarModalNuevoRegistro() {
            document.getElementById('modalNuevo').classList.add('hidden');
            document.getElementById('modalNuevo').classList.remove('flex');
        }

        function guardarNuevoRegistro(e) {
            e.preventDefault();
            if (!puedeEditar) { alert('Solo los administradores pueden registrar manualmente.');return; }
            const hoy = new Date();
            const fechaFmt = hoy.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
            const fechaISO = hoy.toISOString().split('T')[0];
            const horaFmt = hoy.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

            const nuevo = {
                id: Date.now(),
                fecha: fechaFmt,
                fechaRaw: fechaISO,
                nombre: document.getElementById('nuevoNombre').value,
                carrera: document.getElementById('nuevaCarrera').value,
                cuatrimestre: document.getElementById('nuevoCuatrimestre').value,
                grupo: document.getElementById('nuevoGrupo').value,
                laboratorio: document.getElementById('nuevoLab').value,
                practica: document.getElementById('nuevoProposito').value,
                horaEntrada: horaFmt,
                horaSalida: "Aún dentro",
                equipo: document.getElementById('nuevoEquipo').value
            };

            todosLosRegistros.unshift(nuevo);
            BitaSys.bitacora.guardar(todosLosRegistros);
            cerrarModalNuevoRegistro();
            document.getElementById('formNuevo').reset();
            limpiarFiltros();
        }

        // EXPORTACIÓN A PDF EXACTA UTILIZANDO JSPDF Y AUTOTABLE
        function exportarPDF() {
            if (rolServidor!=='SUPERADMINISTRADOR') {
                alert('La descarga de PDF requiere ser Super Administrador.');return;
            }
            window.location.href='/api/reportes/pdf';
        }

        // Atajo teclado F5
        window.addEventListener('keydown', function(e) {
            if (e.key === 'F5') {
                e.preventDefault();
                refrescarDatos();
            }
        });

        // Inicialización al cargar página
        // El controlador se carga después de consultar la API: DOM ya está listo.
        const selectorRol=document.getElementById('userRole');
        if(selectorRol){
           selectorRol.value=rolServidor;
           selectorRol.disabled=true;
        }
        const botones=Array.from(document.querySelectorAll('button'));
        if(!puedeEditar){
          botones.filter(b=>/nuevo registro|agregar registro/i.test(b.textContent)).forEach(b=>b.disabled=true);
        }
        establecerFechasFiltro();
        cargarTabla(todosLosRegistros);
        // Autocompletado opcional desde el segundo carácter; el usuario
        // puede escribir libremente sin elegir ninguna sugerencia.
        const entradaNombre=document.getElementById('nuevoNombre');
        const sugerencias=document.getElementById('autocompletarUsuario');
        const coincidencias=new Map();
        if(entradaNombre && sugerencias){
          entradaNombre.addEventListener('input',async()=>{
            const nombre=entradaNombre.value.trim();
            if(coincidencias.has(nombre)){
              const dato=coincidencias.get(nombre);
              document.getElementById('detalleUsuario').textContent=
                  [dato.correo,dato.area].filter(Boolean).join(' · ');
              if(dato.grupo)document.getElementById('nuevoGrupo').value=dato.grupo;
              const listaCarreras=document.getElementById('nuevaCarrera');
              if(dato.carrera && [...listaCarreras.options].some(o=>o.value===dato.carrera))listaCarreras.value=dato.carrera;
            }
            if(nombre.length<2){sugerencias.replaceChildren();return;}
            try{
              const r=await BitaSys.api('/api/autocompletar?nombre='+encodeURIComponent(nombre));
              sugerencias.replaceChildren();coincidencias.clear();
              r.resultados.forEach(d=>{
                const completo=d.nombre+' '+d.apellido_paterno;
                coincidencias.set(completo,d);
                const opt=document.createElement('option');opt.value=completo;sugerencias.append(opt);
              });
            }catch(e){console.warn('Autocompletar:',e.message);}
          });
        }
    
