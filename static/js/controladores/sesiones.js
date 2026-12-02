
// =====================================================
// DATOS DE DEMOSTRACIÓN
// Sustituye estos catálogos por los datos de tus clases
// EquipoFuncion, SoftwareFuncion y HorarioFuncion.
// =====================================================

const parametros = new URLSearchParams(location.search);

const usuarioSesion = BitaSys.sesion.actual();
const usuario = {
    nombre: usuarioSesion?.nombre || 'Usuario',
    apellidoPaterno: usuarioSesion?.apellido || '',
    matricula: usuarioSesion?.matricula,
    idRol: usuarioSesion?.rol === 'OBSERVADOR' ? 4 : 1
};

document.getElementById("usuarioTexto").textContent =
    `${usuario.nombre} ${usuario.apellidoPaterno} (${usuario.matricula})`;

const equiposPorLaboratorio = BitaSys.equipos.todos().reduce((map,eq) => {
    if (!map[eq.laboratorio]) map[eq.laboratorio]=[];
    map[eq.laboratorio].push({id:eq.id,nombre:eq.nombre});
    return map;
}, {});

const softwareDemo = {
    "Laboratorio 1": ["Visual Studio Code", "Google Chrome", "Java JDK"],
    "Laboratorio 2": ["NetBeans", "MySQL Workbench", "Java JDK"],
    "Laboratorio 3": ["Visual Studio Code", "Python", "Git"],
    "Laboratorio de Redes": ["Packet Tracer", "Wireshark", "PuTTY"]
};

const softwarePorLaboratorio={...softwareDemo};
BitaSys.software.todos().forEach(sw => (sw.laboratorios||[]).forEach(lab => {
    softwarePorLaboratorio[lab] ??= [];
    if (!softwarePorLaboratorio[lab].includes(sw.nombre)) softwarePorLaboratorio[lab].push(sw.nombre);
}));

// Los horarios se guardan como datos de ejemplo en memoria.
const horariosEjemplo = BitaSys.horarios.todos();

// Sesiones activas simuladas durante el uso de esta página.
let sesionesActivas = BitaSys.sesiones.todos();

const laboratorio = document.getElementById("laboratorio");
const equipo = document.getElementById("equipo");
const proposito = document.getElementById("proposito");
const estadoEquipo = document.getElementById("estadoEquipo");
const sesionInfo = document.getElementById("sesionInfo");
const estadoLaboratorio = document.getElementById("estadoLaboratorio");
const listaSoftware = document.getElementById("listaSoftware");
const btnEntrada = document.getElementById("btnEntrada");
const btnSalida = document.getElementById("btnSalida");
const btnRegresar = document.getElementById("btnRegresar");
const mensaje = document.getElementById("mensaje");

let soloLectura = usuario.idRol === 4;

// =====================================================
// FUNCIONES AUXILIARES
// =====================================================

function mostrarMensaje(texto, tipo) {
    mensaje.textContent = texto;
    mensaje.className = "mensaje " + (tipo || "");
}

function sesionDelUsuario() {
    return sesionesActivas.find(
        sesion => String(sesion.matricula) === String(usuario.matricula)
    );
}

function equipoOcupado(idEquipo) {
    return sesionesActivas.some(sesion => sesion.equipoId === idEquipo);
}

function laboratorioBloqueadoAhora(nombreLab) {
    const ahora = new Date();
    const diaSemana = ahora.getDay();

    // JavaScript: domingo 0, lunes 1, ..., sábado 6.
    const nombresDias = [
        "Domingo", "Lunes", "Martes", "Miércoles",
        "Jueves", "Viernes", "Sábado"
    ];

    const diaActual = nombresDias[diaSemana];
    const horaActual = ahora.getHours() * 60 + ahora.getMinutes();

    return horariosEjemplo.some(horario => {
        if (horario.laboratorio !== nombreLab ||
            horario.dia !== diaActual) {
            return false;
        }

        const [hi, mi] = horario.inicio.split(":").map(Number);
        const [hf, mf] = horario.fin.split(":").map(Number);

        const inicio = hi * 60 + mi;
        const fin = hf * 60 + mf;

        return horaActual >= inicio && horaActual < fin;
    });
}

// =====================================================
// CARGAR EQUIPOS
// =====================================================

function actualizarEquipos() {
    const nombreLab = laboratorio.value;
    const equipos = equiposPorLaboratorio[nombreLab] || [];

    equipo.innerHTML = "";

    if (equipos.length === 0) {
        const opcion = document.createElement("option");
        opcion.value = "";
        opcion.textContent = "No hay equipos registrados";
        equipo.appendChild(opcion);
    } else {
        equipos.forEach(eq => {
            const opcion = document.createElement("option");
            opcion.value = eq.id;
            opcion.textContent = eq.nombre;
            equipo.appendChild(opcion);
        });
    }

    actualizarSoftware();
    actualizarEstadoHorario();
    actualizarEstadoEquipo();
    cargarHorariosTabla();
}

function actualizarSoftware() {
    const programas = softwarePorLaboratorio[laboratorio.value] || [];

    listaSoftware.textContent = programas.length
        ? programas.map(programa => "• " + programa).join("\n")
        : "Sin programas asignados a este laboratorio";
}

function actualizarEstadoHorario() {
    const bloqueado = laboratorioBloqueadoAhora(laboratorio.value);

    estadoLaboratorio.textContent = bloqueado
        ? "LABORATORIO RESERVADO (CLASE)"
        : "LABORATORIO DISPONIBLE";

    estadoLaboratorio.style.color = bloqueado
        ? "var(--rojo)"
        : "var(--verde)";
}

// =====================================================
// ESTADO DE EQUIPO Y SESIÓN
// =====================================================

function actualizarEstadoEquipo() {
    const sesion = sesionDelUsuario();

    if (sesion) {
        estadoEquipo.textContent = "SESIÓN ACTIVA";
        estadoEquipo.className = "estado ocupado";

        sesionInfo.textContent =
            `Uso actual: ${sesion.laboratorio} - ${sesion.equipoNombre}`;

        btnEntrada.disabled = true;
        btnSalida.disabled = soloLectura;
        laboratorio.disabled = true;
        equipo.disabled = true;
        proposito.disabled = true;
        return;
    }

    laboratorio.disabled = soloLectura;
    equipo.disabled = soloLectura;
    proposito.disabled = soloLectura;
    btnSalida.disabled = true;

    const id = Number(equipo.value);
    const eq = (equiposPorLaboratorio[laboratorio.value] || [])
        .find(item => item.id === id);

    if (!eq) {
        estadoEquipo.textContent = "SIN EQUIPO SELECCIONADO";
        estadoEquipo.className = "estado neutro";
        sesionInfo.textContent = "Selecciona un equipo disponible.";
        btnEntrada.disabled = true;
        return;
    }

    if (equipoOcupado(id)) {
        estadoEquipo.textContent = "EQUIPO OCUPADO";
        estadoEquipo.className = "estado ocupado";
        sesionInfo.textContent = "Este equipo tiene una sesión activa.";
        btnEntrada.disabled = true;
    } else {
        estadoEquipo.textContent = "EQUIPO DISPONIBLE";
        estadoEquipo.className = "estado disponible";
        sesionInfo.textContent = "No tienes una sesión activa.";

        btnEntrada.disabled =
            soloLectura || laboratorioBloqueadoAhora(laboratorio.value);
    }
}

// =====================================================
// REGISTRAR ENTRADA
// =====================================================

async function registrarEntrada() {
    if(soloLectura){mostrarMensaje('No tienes autorización para registrar entradas.','error');return;}
    const eqId=Number(equipo.value);
    const eq=(equiposPorLaboratorio[laboratorio.value]||[]).find(x=>x.id===eqId);
    if(!eq || !proposito.value.trim()){
        mostrarMensaje('Selecciona un equipo e indica el propósito.','error');return;
    }
    if(sesionDelUsuario() || equipoOcupado(eq.id) || laboratorioBloqueadoAhora(laboratorio.value)){
        mostrarMensaje('El equipo o el laboratorio está ocupado.','error');return;
    }
    btnEntrada.disabled=true;
    try {
        await BitaSys.api('/api/sesiones/entrada',{method:'POST',
            body:JSON.stringify({id_equipo:eqId,laboratorio:laboratorio.value,proposito:proposito.value.trim()})});
        await BitaSys.actualizar();
        sesionesActivas=BitaSys.sesiones.todos();
        proposito.value='';mostrarMensaje('¡Entrada registrada en la base de datos!','exito');
        actualizarEquipos();actualizarEstadoEquipo();
    } catch(e){mostrarMensaje(e.message,'error');}
    finally{btnEntrada.disabled=false;}
}

// =====================================================
// REGISTRAR SALIDA
// =====================================================

async function registrarSalida() {
    if(soloLectura){mostrarMensaje('No tienes permiso para registrar salidas.','error');return;}
    btnSalida.disabled=true;
    try{
        await BitaSys.api('/api/sesiones/salida',{method:'POST',body:JSON.stringify({})});
        await BitaSys.actualizar();
        sesionesActivas=BitaSys.sesiones.todos();
        proposito.value='';mostrarMensaje('¡Salida registrada en la base de datos!','exito');
        actualizarEquipos();actualizarEstadoEquipo();
    }catch(e){mostrarMensaje(e.message,'error');}
    finally{btnSalida.disabled=false;}
}

// =====================================================
// TABLA SEMANAL DE HORARIOS
// =====================================================

function cargarHorariosTabla() {
    const tbody = document.getElementById("tablaHorarios");
    tbody.innerHTML = "";

    let contador = 0;

    for (let hora = 8 * 60; hora <= 21 * 60; hora += 30) {
        const h = String(Math.floor(hora / 60)).padStart(2, "0");
        const m = String(hora % 60).padStart(2, "0");
        const horaTexto = `${h}:${m}`;

        const fila = document.createElement("tr");

        const celdaHora = document.createElement("td");
        celdaHora.textContent = horaTexto;
        fila.appendChild(celdaHora);

        const dias = [
            "Lunes", "Martes", "Miércoles",
            "Jueves", "Viernes", "Sábado"
        ];

        dias.forEach(dia => {
            const celda = document.createElement("td");

            const bloqueo = horariosEjemplo.find(horario => {
                if (horario.laboratorio !== laboratorio.value ||
                    horario.dia !== dia) {
                    return false;
                }

                return horaTexto >= horario.inicio &&
                    horaTexto < horario.fin;
            });

            if (bloqueo) {
                celda.textContent = bloqueo.motivo;
                celda.classList.add("reservado");
                celda.title =
                    `${bloqueo.motivo}: ${bloqueo.inicio} - ${bloqueo.fin}`;
                contador++;
            }

            fila.appendChild(celda);
        });

        tbody.appendChild(fila);
    }

    document.getElementById("contadorHorarios").textContent =
        `Bloques reservados esta semana: ${contador}`;
}

// =====================================================
// EVENTOS
// =====================================================

laboratorio.addEventListener("change", () => {
    actualizarEquipos();
    mostrarMensaje("", "");
});

equipo.addEventListener("change", () => {
    actualizarEstadoEquipo();
    mostrarMensaje("", "");
});

btnEntrada.addEventListener("click", registrarEntrada);
btnSalida.addEventListener("click", registrarSalida);

btnRegresar.addEventListener("click", () => {
    if (history.length > 1) {
        history.back();
    } else {
        location.href = "../index.html";
    }
});

// Enter registra la entrada si el botón está habilitado.
// Escape regresa a la pantalla anterior.
document.addEventListener("keydown", evento => {
    if (evento.key === "Escape") {
        btnRegresar.click();
        return;
    }

    if (evento.key === "Enter") {
        const elemento = document.activeElement;

        // En el campo propósito, Enter permite escribir varias líneas.
        if (elemento === proposito) return;

        if (btnEntrada.disabled === false) {
            evento.preventDefault();
            registrarEntrada();
        }
    }
});

// =====================================================
// MODO SOLO LECTURA Y CARGA INICIAL
// =====================================================

if (soloLectura) {
    laboratorio.disabled = true;
    equipo.disabled = true;
    proposito.disabled = true;
    btnEntrada.disabled = true;
    btnSalida.disabled = true;
    mostrarMensaje("Modo Solo Lectura Activado", "");
}

// Mostrar laboratorios dados de alta y disponibles en el catálogo.
[...new Set([...Object.keys(equiposPorLaboratorio), ...BitaSys.laboratorios.todos().map(l => l.nombre)])].forEach(nombre => {
    if (![...laboratorio.options].some(op => op.value === nombre)) laboratorio.add(new Option(nombre,nombre));
});
actualizarEquipos();
actualizarEstadoEquipo();

