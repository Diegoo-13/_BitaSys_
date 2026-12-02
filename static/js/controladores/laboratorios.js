
/*
 * DEMOSTRACIÓN LOCAL:
 * Los datos se guardan en el almacenamiento local del navegador.
 * Esto NO sustituye la base de datos ni el backend Java.
 */

// La persistencia es responsabilidad del modelo BitaSys.laboratorios.

const tablaLaboratorios = document.getElementById("tablaLaboratorios");
const buscar = document.getElementById("buscar");
const nombreLaboratorio = document.getElementById("nombreLaboratorio");
const contador = document.getElementById("contador");
const mensajeFormulario = document.getElementById("mensajeFormulario");
const modoEdicion = document.getElementById("modoEdicion");
const botonGuardar = document.getElementById("guardar");
const botonCancelar = document.getElementById("cancelar");
const botonEditar = document.getElementById("editar");
const botonEliminar = document.getElementById("eliminar");
const dialogoEliminar = document.getElementById("dialogoEliminar");

let laboratorios = cargarAlmacenamiento();
let laboratorioSeleccionado = null;
let laboratorioEnEdicion = null;
let siguienteId = Math.max(0, ...laboratorios.map(l => l.id)) + 1;
let idPendienteEliminar = null;

/*
 * Para probar el modo observador, abre el archivo con:
 * ?rol=OBSERVADOR&usuario=Nombre
 */
const parametros = new URLSearchParams(window.location.search);
const rol = (BitaSys.sesion.actual()?.rol || "OBSERVADOR").toUpperCase();
const usuario = parametros.get("usuario") || "Invitado";
const soloLectura = !["ADMINISTRADOR","SUPERADMINISTRADOR"].includes(rol);

document.getElementById("usuario").textContent = "Usuario: " + usuario;
document.getElementById("avisoLectura").hidden = !soloLectura;

function cargarAlmacenamiento() {
    return BitaSys.laboratorios.todos();
}
function guardarAlmacenamiento() {
    return BitaSys.laboratorios.guardar(laboratorios);
}

function mostrarMensaje(texto, tipo = "info") {
    mensajeFormulario.textContent = texto;
    mensajeFormulario.className = "mensaje " + tipo;
}

function validarNombre(nombre) {
    if (!nombre) {
        return "El nombre del laboratorio es obligatorio.";
    }

    if (!/^[a-zA-Z0-9_\-\sáéíóúÁÉÍÓÚñÑ]+$/.test(nombre)) {
        return "Solo se permiten letras, números, guiones y espacios.";
    }

    return null;
}

function obtenerFiltrados() {
    const texto = buscar.value.trim().toLowerCase();

    return laboratorios.filter(lab =>
        String(lab.id).includes(texto) ||
        lab.nombre.toLowerCase().includes(texto)
    ).sort((a, b) => a.id - b.id);
}

function renderizarTabla() {
    tablaLaboratorios.innerHTML = "";

    const lista = obtenerFiltrados();

    lista.forEach(lab => {
        const fila = document.createElement("tr");
        fila.tabIndex = 0;

        if (laboratorioSeleccionado === lab.id) {
            fila.classList.add("seleccionada");
            fila.setAttribute("aria-selected", "true");
        }

        const celdaId = document.createElement("td");
        celdaId.textContent = lab.id;

        const celdaNombre = document.createElement("td");
        celdaNombre.textContent = lab.nombre;

        fila.append(celdaId, celdaNombre);

        fila.addEventListener("click", () => seleccionarLaboratorio(lab.id));

        fila.addEventListener("dblclick", () => {
            seleccionarLaboratorio(lab.id);
            if (!soloLectura) editarSeleccionado();
        });

        fila.addEventListener("keydown", evento => {
            if (evento.key === "Enter") {
                seleccionarLaboratorio(lab.id);
            }

            if (evento.key === "F2" && !soloLectura) {
                seleccionarLaboratorio(lab.id);
                editarSeleccionado();
            }
        });

        tablaLaboratorios.appendChild(fila);
    });

    document.getElementById("mensajeVacio").hidden = lista.length !== 0;
    contador.textContent = `Mostrando ${lista.length} de ${laboratorios.length} laboratorios`;

    actualizarPermisos();
}

function actualizarPermisos() {
    botonGuardar.disabled = soloLectura;
    botonCancelar.disabled = soloLectura || laboratorioEnEdicion === null;
    botonEditar.disabled = soloLectura || laboratorioSeleccionado === null;
    botonEliminar.disabled = soloLectura || laboratorioSeleccionado === null;
    nombreLaboratorio.disabled = soloLectura;
}

function seleccionarLaboratorio(id) {
    laboratorioSeleccionado = id;
    renderizarTabla();
}

function limpiarFormulario() {
    laboratorioEnEdicion = null;
    nombreLaboratorio.value = "";
    modoEdicion.textContent = "";
    botonGuardar.textContent = "Guardar Laboratorio";
    botonGuardar.className = "btn-verde";
    botonCancelar.disabled = true;

    mostrarMensaje("");
    renderizarTabla();
    nombreLaboratorio.focus();
}

function editarSeleccionado() {
    if (soloLectura) return;

    if (laboratorioSeleccionado === null) {
        mostrarMensaje("Selecciona un laboratorio de la tabla.", "error");
        return;
    }

    const lab = laboratorios.find(item => item.id === laboratorioSeleccionado);

    if (!lab) {
        mostrarMensaje("No se encontró el laboratorio seleccionado.", "error");
        return;
    }

    laboratorioEnEdicion = lab.id;
    nombreLaboratorio.value = lab.nombre;

    modoEdicion.textContent = `Modo Edición (ID: ${lab.id})`;
    botonGuardar.textContent = "Actualizar Laboratorio";
    botonGuardar.className = "btn-dorado";
    botonCancelar.disabled = false;

    mostrarMensaje("Editando laboratorio...", "info");
    renderizarTabla();
    nombreLaboratorio.focus();
    nombreLaboratorio.select();
}

function guardarOActualizar() {
    if (soloLectura) return;

    let nombre = nombreLaboratorio.value.trim().toUpperCase();
    const error = validarNombre(nombre);

    if (error) {
        mostrarMensaje(error, "error");
        nombreLaboratorio.focus();
        return;
    }

    const duplicado = laboratorios.find(lab =>
        lab.nombre.toUpperCase() === nombre &&
        lab.id !== laboratorioEnEdicion
    );

    if (duplicado) {
        mostrarMensaje(`El laboratorio "${nombre}" ya existe.`, "error");
        nombreLaboratorio.focus();
        return;
    }

    const copiaAnterior = JSON.stringify(laboratorios);

    if (laboratorioEnEdicion !== null) {
        const lab = laboratorios.find(item => item.id === laboratorioEnEdicion);

        if (!lab) {
            mostrarMensaje("No se encontró el laboratorio que deseas actualizar.", "error");
            return;
        }

        lab.nombre = nombre;
        laboratorioSeleccionado = lab.id;
    } else {
        const nuevo = {
            id: siguienteId++,
            nombre
        };

        laboratorios.push(nuevo);
        laboratorioSeleccionado = nuevo.id;
    }

    if (!guardarAlmacenamiento()) {
        laboratorios = JSON.parse(copiaAnterior);
        renderizarTabla();
        return;
    }

    mostrarMensaje(
        laboratorioEnEdicion === null
            ? "Laboratorio guardado correctamente."
            : "Laboratorio actualizado correctamente.",
        "exito"
    );

    laboratorioEnEdicion = null;
    nombreLaboratorio.value = "";
    modoEdicion.textContent = "";
    botonGuardar.textContent = "Guardar Laboratorio";
    botonGuardar.className = "btn-verde";
    botonCancelar.disabled = true;

    renderizarTabla();
}

function eliminarSeleccionado() {
    if (soloLectura) return;

    if (laboratorioSeleccionado === null) {
        mostrarMensaje("Selecciona un laboratorio de la tabla primero.", "error");
        return;
    }

    const lab = laboratorios.find(item => item.id === laboratorioSeleccionado);

    if (!lab) {
        mostrarMensaje("No se encontró el laboratorio seleccionado.", "error");
        return;
    }

    idPendienteEliminar = lab.id;
    document.getElementById("textoConfirmacion").textContent =
        `¿Estás seguro de eliminar el laboratorio ${lab.nombre} (ID: ${lab.id})?`;

    dialogoEliminar.showModal();
}

function confirmarEliminacion() {
    if (idPendienteEliminar === null || soloLectura) return;

    const anterior = JSON.stringify(laboratorios);

    laboratorios = laboratorios.filter(lab => lab.id !== idPendienteEliminar);

    if (!guardarAlmacenamiento()) {
        laboratorios = JSON.parse(anterior);
        renderizarTabla();
        return;
    }

    if (laboratorioEnEdicion === idPendienteEliminar) {
        laboratorioEnEdicion = null;
        nombreLaboratorio.value = "";
        modoEdicion.textContent = "";
        botonGuardar.textContent = "Guardar Laboratorio";
        botonGuardar.className = "btn-verde";
        botonCancelar.disabled = true;
    }

    laboratorioSeleccionado = null;
    idPendienteEliminar = null;

    dialogoEliminar.close();
    renderizarTabla();
    mostrarMensaje("Laboratorio eliminado correctamente.", "exito");
}

botonGuardar.addEventListener("click", guardarOActualizar);
botonCancelar.addEventListener("click", limpiarFormulario);
botonEditar.addEventListener("click", editarSeleccionado);
botonEliminar.addEventListener("click", eliminarSeleccionado);
buscar.addEventListener("input", renderizarTabla);

document.getElementById("cancelarEliminar").addEventListener("click", () => {
    idPendienteEliminar = null;
    dialogoEliminar.close();
});

document.getElementById("confirmarEliminar").addEventListener("click", confirmarEliminacion);

document.getElementById("regresar").addEventListener("click", () => {
    if (history.length > 1) {
        history.back();
    } else {
        mostrarMensaje("No hay una página anterior. Puedes regresar al menú desde tu aplicación.", "info");
    }
});

document.addEventListener("keydown", evento => {
    if (evento.ctrlKey && evento.key.toLowerCase() === "g") {
        evento.preventDefault();

        if (!soloLectura) {
            guardarOActualizar();
        }
    }

    if (evento.key === "Escape" && !dialogoEliminar.open) {
        if (laboratorioEnEdicion !== null) {
            limpiarFormulario();
        }
    }

    if (evento.key === "F5") {
        // El navegador puede refrescar la página normalmente.
        // Los datos guardados localmente se conservan.
        mostrarMensaje("Los datos locales se cargarán al actualizar.", "info");
    }
});

if (soloLectura) {
    mostrarMensaje("Modo solo lectura: no puedes modificar registros.", "info");
}

renderizarTabla();

