
"use strict";

/*
 * CONFIGURACIÓN DEL USUARIO ACTIVO
 * idRol: 3 = SUPERADMINISTRADOR
 * Otros roles: ADMINISTRADOR, OBSERVADOR o ALUMNO.
 *
 * En una aplicación real, el rol debe validarse también en el servidor.
 */
// El rol se toma de la sesión que verificó Flask.
const cuenta=BitaSys.sesion.actual();
const ADMIN_ACTUAL={
    matricula: cuenta?.matricula || '',
    nombre: cuenta?.nombre || 'Usuario',
    apellidoPaterno: '',
    rol: cuenta?.rol || 'OBSERVADOR',
    idRol: cuenta?.rol === 'SUPERADMINISTRADOR' ? 3 : 2
};

const esSuperAdmin = ADMIN_ACTUAL.idRol === 3;

/*
 * CATÁLOGO DE EJEMPLO.
 * Sustituye estas áreas y carreras por las de tu sistema.
 */
const catalogo = {
    "Tecnologías de la Información": [
        "Desarrollo de Software Multiplataforma",
        "Infraestructura de Redes Digitales"
    ],
    "Industrial": [
        "Procesos Industriales",
        "Mantenimiento Industrial"
    ],
    "Administración": [
        "Administración"
    ]
};

/*
 * DATOS DE DEMOSTRACIÓN.
 * En la versión Java estos datos provienen de UsuarioFuncion.
 */
let usuarios = BitaSys.usuarios.todos().map(u => ({...u, matricula:String(u.matricula), apellido:u.apellido ?? u.apellidoPaterno ?? ""}));

let usuariosSeleccionados = new Set();
let usuariosVisibles = [];

const $ = id => document.getElementById(id);

function inicializar() {
    $("nombre-admin").textContent =
        `${ADMIN_ACTUAL.nombre} ${ADMIN_ACTUAL.apellidoPaterno}`;

    $("rol-admin").textContent = ADMIN_ACTUAL.rol;

    $("modo-admin").textContent = esSuperAdmin
        ? "Modo Superadministrador"
        : "Modo Administrador (Solo consulta)";

    if (!esSuperAdmin) {
        document.querySelectorAll(".solo-super").forEach(boton => {
            boton.classList.add("oculto");
        });
        $("encabezado-seleccion").classList.add("oculto");
    }

    cargarAreas();
    actualizarCarreras();
    configurarEventos();
    renderizarTabla();
}

function cargarAreas() {
    const select = $("filtro-area");
    select.replaceChildren();

    agregarOpcion(select, "Todas las áreas", "Todas las áreas");

    Object.keys(catalogo).forEach(area => {
        agregarOpcion(select, area, area);
    });
}

function actualizarCarreras() {
    const select = $("filtro-carrera");
    const area = $("filtro-area").value;
    const carreraAnterior = select.value;

    select.replaceChildren();
    agregarOpcion(select, "Todas las carreras", "Todas las carreras");

    const carreras = area === "Todas las áreas"
        ? [...new Set(Object.values(catalogo).flat())]
        : (catalogo[area] || []);

    carreras.forEach(carrera => agregarOpcion(select, carrera, carrera));

    if (carreras.includes(carreraAnterior)) {
        select.value = carreraAnterior;
    }
}

function agregarOpcion(select, texto, valor) {
    const opcion = document.createElement("option");
    opcion.textContent = texto;
    opcion.value = valor;
    select.appendChild(opcion);
}

function configurarEventos() {
    $("filtro-rol").addEventListener("change", renderizarTabla);
    $("filtro-area").addEventListener("change", () => {
        actualizarCarreras();
        renderizarTabla();
    });
    $("filtro-carrera").addEventListener("change", renderizarTabla);
    $("busqueda").addEventListener("input", renderizarTabla);

    $("limpiar").addEventListener("click", limpiarFiltros);

    $("seleccionar-todos").addEventListener("click", () => {
        usuariosVisibles.forEach(usuario => {
            if (usuario.matricula !== ADMIN_ACTUAL.matricula) {
                usuariosSeleccionados.add(usuario.matricula);
            }
        });
        renderizarTabla();
    });

    $("quitar-seleccion").addEventListener("click", () => {
        usuariosSeleccionados.clear();
        renderizarTabla();
    });

    $("eliminar").addEventListener("click", prepararEliminacion);

    $("cancelar-eliminar").addEventListener("click", () => {
        $("dialogo-eliminar").close();
    });

    $("confirmar-eliminar").addEventListener("click", confirmarEliminacion);

    $("nuevo").addEventListener("click", () => {
        // Cambia esta ruta por la página de registro de usuarios de tu proyecto.
        window.location.href = "registro-usuario.html";
    });

    $("regresar").addEventListener("click", regresar);

    document.addEventListener("keydown", evento => {
        if (evento.key === "Escape") {
            if ($("dialogo-eliminar").open) {
                $("dialogo-eliminar").close();
            } else {
                regresar();
            }
        }

        if (evento.key === "F5") {
            evento.preventDefault();
            renderizarTabla();
            mostrarMensaje("Listado actualizado.");
        }
    });
}

function limpiarFiltros() {
    $("filtro-rol").value = "Todos";
    $("filtro-area").value = "Todas las áreas";
    actualizarCarreras();
    $("filtro-carrera").value = "Todas las carreras";
    $("busqueda").value = "";
    renderizarTabla();
}

function renderizarTabla() {
    const rol = $("filtro-rol").value;
    const area = $("filtro-area").value;
    const carrera = $("filtro-carrera").value;
    const busqueda = $("busqueda").value.trim().toLocaleLowerCase("es");

    usuariosVisibles = usuarios.filter(usuario => {
        const coincideRol = rol === "Todos" || usuario.rol === rol;

        const coincideArea = area === "Todas las áreas"
            || usuario.area === area;

        const coincideCarrera = carrera === "Todas las carreras"
            || usuario.carrera === carrera;

        const texto = [
            usuario.matricula,
            usuario.nombre,
            usuario.apellido
        ].join(" ").toLocaleLowerCase("es");

        return coincideRol && coincideArea && coincideCarrera
            && texto.includes(busqueda);
    });

    const cuerpo = $("cuerpo-tabla");
    cuerpo.replaceChildren();

    usuariosVisibles.forEach(usuario => {
        const fila = document.createElement("tr");

        if (esSuperAdmin) {
            const celdaSeleccion = document.createElement("td");
            celdaSeleccion.className = "centro";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.className = "checkbox-usuario";
            checkbox.checked = usuariosSeleccionados.has(usuario.matricula);
            checkbox.setAttribute(
                "aria-label",
                `Seleccionar usuario ${usuario.nombre} ${usuario.apellido}`
            );

            const esUsuarioActual =
                usuario.matricula === ADMIN_ACTUAL.matricula;

            checkbox.disabled = esUsuarioActual;

            checkbox.addEventListener("change", () => {
                if (checkbox.checked) {
                    usuariosSeleccionados.add(usuario.matricula);
                } else {
                    usuariosSeleccionados.delete(usuario.matricula);
                }
                actualizarContador();
            });

            celdaSeleccion.appendChild(checkbox);
            fila.appendChild(celdaSeleccion);
        }

        agregarCelda(fila, usuario.matricula, "centro");
        agregarCelda(fila, usuario.nombre);
        agregarCelda(fila, usuario.apellido);

        const celdaRol = document.createElement("td");
        const etiqueta = document.createElement("span");
        etiqueta.className = "etiqueta-rol";

        if (usuario.rol === "ALUMNO") {
            etiqueta.classList.add("alumno");
        } else if (usuario.rol === "OBSERVADOR") {
            etiqueta.classList.add("observador");
        }

        etiqueta.textContent = usuario.rol;
        celdaRol.appendChild(etiqueta);
        fila.appendChild(celdaRol);

        agregarCelda(fila, usuario.area || "—");
        agregarCelda(fila, usuario.carrera || "—");
        agregarCelda(fila, usuario.cuatrimestre || "—", "centro");
        agregarCelda(fila, usuario.grupo || "—", "centro");

        cuerpo.appendChild(fila);
    });

    $("sin-resultados").classList.toggle(
        "oculto", usuariosVisibles.length > 0
    );

    actualizarContador();
}

function agregarCelda(fila, valor, clase = "") {
    const celda = document.createElement("td");
    celda.textContent = String(valor);
    if (clase) celda.className = clase;
    fila.appendChild(celda);
}

function actualizarContador() {
    $("contador").textContent =
        `Mostrando ${usuariosVisibles.length} usuarios`;

    if (esSuperAdmin) {
        const seleccionadosVisibles = usuariosVisibles.filter(usuario =>
            usuariosSeleccionados.has(usuario.matricula)
        ).length;

        $("contador").textContent +=
            ` | ${seleccionadosVisibles} seleccionados`;
    }
}

function prepararEliminacion() {
    if (!esSuperAdmin) {
        mostrarMensaje("No tienes permisos para eliminar usuarios.");
        return;
    }

    const seleccionados = usuarios.filter(usuario =>
        usuariosSeleccionados.has(usuario.matricula)
        && usuario.matricula !== ADMIN_ACTUAL.matricula
    );

    if (seleccionados.length === 0) {
        mostrarMensaje("Marca al menos un usuario para eliminar.");
        return;
    }

    $("texto-confirmacion").textContent =
        `Se eliminarán ${seleccionados.length} usuario(s):`;

    const lista = $("lista-eliminar");
    lista.replaceChildren();

    seleccionados.forEach(usuario => {
        const elemento = document.createElement("li");
        elemento.textContent =
            `${usuario.nombre} ${usuario.apellido} — Matrícula: ${usuario.matricula}`;
        lista.appendChild(elemento);
    });

    $("dialogo-eliminar").showModal();
}

function confirmarEliminacion() {
    if (!esSuperAdmin) return;

    const seleccionados = [...usuariosSeleccionados].filter(matricula =>
        matricula !== ADMIN_ACTUAL.matricula
    );

    if (seleccionados.length === 0) {
        $("dialogo-eliminar").close();
        mostrarMensaje("No hay usuarios para eliminar.");
        return;
    }

    const cantidadAntes = usuarios.length;

    usuarios = usuarios.filter(usuario =>
        !seleccionados.includes(usuario.matricula)
    );

    BitaSys.usuarios.guardar(usuarios);
    usuariosSeleccionados.clear();
    $("dialogo-eliminar").close();
    renderizarTabla();

    const eliminados = cantidadAntes - usuarios.length;
    mostrarMensaje(
        `${eliminados} usuario(s) eliminado(s) de la demostración.`
    );
}

function mostrarMensaje(texto) {
    const mensaje = $("mensaje");
    mensaje.textContent = texto;
    mensaje.classList.remove("oculto");

    // Se oculta el aviso al volver a interactuar con la página.
    mensaje.addEventListener("click", () => {
        mensaje.classList.add("oculto");
    }, { once: true });
}

function regresar() {
    // Cambia esta ruta si tu menú principal tiene otro nombre.
    window.location.href = "../index.html";
}

inicializar();

