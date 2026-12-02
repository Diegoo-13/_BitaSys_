
const dias = [
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado"
];

const laboratorio = document.getElementById("laboratorio");
const diaFiltro = document.getElementById("dia");
const tabla = document.getElementById("tablaHorarios");
const contador = document.getElementById("contador");
const mensaje = document.getElementById("mensaje");
const archivoExcel = document.getElementById("archivoExcel");
const dialogo = document.getElementById("confirmacion");

let horarios = BitaSys.horarios.todos();


function mostrarMensaje(texto, tipo = "exito") {
    mensaje.textContent = texto;
    mensaje.style.color = tipo === "error" ? "#E74C3C" : "#16834A";
}

function horaAMinutos(hora) {
    const partes = hora.split(":").map(Number);
    return partes[0] * 60 + partes[1];
}

function cargarHorarios() {
    tabla.innerHTML = "";
    celdaSeleccionada = null;

    const lab = laboratorio.value;
    const dia = diaFiltro.value;
    let total = 0;

    horas.forEach(hora => {
        const fila = document.createElement("tr");

        const celdaHora = document.createElement("td");
        celdaHora.className = "hora";
        celdaHora.textContent = hora;
        fila.appendChild(celdaHora);

        dias.forEach(nombreDia => {
            const celda = document.createElement("td");

            const horario = horarios.find(item =>
                item.laboratorio === lab &&
                item.dia === nombreDia &&
                horaAMinutos(hora) >= horaAMinutos(item.inicio) &&
                horaAMinutos(hora) < horaAMinutos(item.fin)
            );

            const visible = dia === "Todos" || dia === nombreDia;

            if (visible && horario) {
                celda.textContent = horario.motivo;
                celda.classList.add("bloqueado");
                celda.tabIndex = 0;
                celda.setAttribute(
                    "aria-label",
                    `${nombreDia}, ${hora}, ${horario.motivo}`
                );

                celda.addEventListener("click", () => {
                    seleccionarCelda(celda, horario, hora);
                });

                celda.addEventListener("keydown", evento => {
                    if (evento.key === "Enter" || evento.key === " ") {
                        evento.preventDefault();
                        seleccionarCelda(celda, horario, hora);
                    }
                });

                total++;
            } else if (!visible) {
                celda.style.background = "#FAFAFA";
            }

            fila.appendChild(celda);
        });

        tabla.appendChild(fila);
    });

    contador.textContent = `Horarios: ${total} bloques`;
}

function seleccionarCelda(celda, horario, hora) {
    document.querySelectorAll("td.seleccionado").forEach(elemento => {
        elemento.classList.remove("seleccionado");
    });

    celda.classList.add("seleccionado");

    celdaSeleccionada = {
        celda,
        horario,
        hora
    };

    mostrarMensaje(
        `Seleccionado: ${horario.dia}, ${hora}`
    );
}

document.getElementById("eliminarHorario").addEventListener("click", () => {
    if (!celdaSeleccionada) {
        mostrarMensaje("Selecciona una celda verde con horario.", "error");
        return;
    }

    horarioPendiente = celdaSeleccionada.horario;

    document.getElementById("detalleHorario").innerHTML = `
        <p><strong>Laboratorio:</strong> ${escaparHTML(horarioPendiente.laboratorio)}</p>
        <p><strong>Día:</strong> ${escaparHTML(horarioPendiente.dia)}</p>
        <p><strong>Hora:</strong> ${escaparHTML(horarioPendiente.inicio)} - ${escaparHTML(horarioPendiente.fin)}</p>
        <p><strong>Motivo:</strong> ${escaparHTML(horarioPendiente.motivo)}</p>
    `;

    dialogo.showModal();
});

document.getElementById("cancelarEliminar").addEventListener("click", () => {
    dialogo.close();
    horarioPendiente = null;
});

document.getElementById("confirmarEliminar").addEventListener("click", () => {
    if (horarioPendiente) {
        horarios = horarios.filter(item => item.id !== horarioPendiente.id);
        BitaSys.horarios.guardar(horarios);
        horarioPendiente = null;
        dialogo.close();
        cargarHorarios();
        mostrarMensaje("Horario eliminado de la demostración.");
    }
});

function escaparHTML(texto) {
    return String(texto).replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[caracter]);
}

// Importación de archivos .xls y .xlsx.
// El Excel debe incluir una columna HORA y después los días de la semana.
archivoExcel.addEventListener("change", async evento => {
    const archivo = evento.target.files[0];

    if (!archivo) return;

    if (typeof XLSX === "undefined") {
        mostrarMensaje(
            "No se pudo cargar la biblioteca de Excel. Revisa tu conexión a internet.",
            "error"
        );
        return;
    }

    try {
        const datos = await archivo.arrayBuffer();
        const libro = XLSX.read(datos, { type: "array" });
        const hoja = libro.Sheets[libro.SheetNames[0]];
        const filas = XLSX.utils.sheet_to_json(hoja, {
            header: 1,
            defval: ""
        });

        const indiceEncabezado = filas.findIndex(fila =>
            fila.some(valor =>
                String(valor).trim().toUpperCase() === "HORA"
            )
        );

        if (indiceEncabezado === -1) {
            throw new Error("No se encontró la columna HORA.");
        }

        const encabezados = filas[indiceEncabezado].map(valor =>
            normalizarTexto(valor)
        );

        const colHora = encabezados.indexOf("hora");

        if (colHora === -1) {
            throw new Error("La columna HORA no es válida.");
        }

        const lab = laboratorio.value;
        let insertados = 0;
        let conflictos = 0;

        for (let i = indiceEncabezado + 1; i < filas.length; i++) {
            const fila = filas[i];
            const rango = String(fila[colHora] ?? "").trim();
            const partes = rango.split("-");

            if (partes.length !== 2) continue;

            const inicio = normalizarHora(partes[0]);
            const fin = normalizarHora(partes[1]);

            if (!inicio || !fin ||
                horaAMinutos(fin) <= horaAMinutos(inicio)) {
                continue;
            }

            dias.forEach((nombreDia, indiceDia) => {
                const columna = colHora + 1 + indiceDia;
                const motivo = String(fila[columna] ?? "").trim();

                if (!motivo) return;

                const existe = horarios.some(item =>
                    item.laboratorio === lab &&
                    item.dia === nombreDia &&
                    horaAMinutos(inicio) < horaAMinutos(item.fin) &&
                    horaAMinutos(fin) > horaAMinutos(item.inicio)
                );

                if (existe) {
                    conflictos++;
                    return;
                }

                horarios.push({
                    id: Date.now() + Math.random(),
                    laboratorio: lab,
                    dia: nombreDia,
                    inicio,
                    fin,
                    motivo
                });

                insertados++;
            });
        }

        BitaSys.horarios.guardar(horarios);
        cargarHorarios();
        mostrarMensaje(
            `Importación terminada: ${insertados} insertados, ${conflictos} conflictos.`,
            conflictos ? "error" : "exito"
        );

    } catch (error) {
        mostrarMensaje("Error al importar: " + error.message, "error");
    }

    archivoExcel.value = "";
});

function normalizarTexto(texto) {
    return String(texto)
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function normalizarHora(valor) {
    if (typeof valor === "number" && valor >= 0 && valor < 1) {
        const minutos = Math.round(valor * 1440);
        return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
    }

    const texto = String(valor).trim();
    const coincidencia = texto.match(/(\d{1,2}):(\d{1,2})/);

    if (!coincidencia) return null;

    const h = Number(coincidencia[1]);
    const m = Number(coincidencia[2]);

    if (h > 23 || m > 59) return null;

    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

laboratorio.addEventListener("change", cargarHorarios);
diaFiltro.addEventListener("change", cargarHorarios);

document.addEventListener("keydown", evento => {
    if (evento.key === "F5") {
        evento.preventDefault();
        cargarHorarios();
        mostrarMensaje("Tabla actualizada.");
    }
});

document.getElementById("regresar").addEventListener("click", () => {
    window.location.href = "../index.html";
});

// Nombre de usuario opcional mediante parámetro de URL ?usuario=Nombre
const parametros = new URLSearchParams(window.location.search);
const nombreUsuario = parametros.get("usuario");

if (nombreUsuario) {
    document.getElementById("usuarioTexto").textContent =
        "Usuario: " + nombreUsuario;
}

// Incorporar los laboratorios dados de alta desde el módulo MVC.
BitaSys.laboratorios.todos().forEach(lab => {
    if (![...laboratorio.options].some(o => o.value === lab.nombre)) {
        laboratorio.add(new Option(lab.nombre, lab.nombre));
    }
});

cargarHorarios();

