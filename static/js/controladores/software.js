
    // =====================================================
    // DATOS DE DEMOSTRACIÓN
    // Sustituye estos arreglos por los datos de tu backend.
    // =====================================================

    const laboratorios = [...new Set([
      'Laboratorio de Cómputo 1','Laboratorio de Cómputo 2',
      'Laboratorio de Redes','Laboratorio de Desarrollo de Software',
      'Laboratorio de Electrónica',
      ...BitaSys.laboratorios.todos().map(l => l.nombre)
    ])];

    let softwares = BitaSys.software.todos();

    // Cambia a true para simular un usuario con permisos de solo lectura.
    const SOLO_LECTURA = false;

    let siguienteId = Math.max(0, ...softwares.map(s => s.id)) + 1;
    let idSeleccionado = null;
    let idEnEdicion = null;
    let idPendienteEliminar = null;

    const filtroLab = document.getElementById("filtroLab");
    const busqueda = document.getElementById("busqueda");
    const cuerpoTabla = document.getElementById("cuerpoTabla");
    const contador = document.getElementById("contador");
    const sinResultados = document.getElementById("sinResultados");

    const formSoftware = document.getElementById("formSoftware");
    const nombreSoftware = document.getElementById("nombreSoftware");
    const listaLaboratorios = document.getElementById("listaLaboratorios");
    const btnGuardar = document.getElementById("btnGuardar");
    const btnCancelar = document.getElementById("btnCancelar");
    const btnEditar = document.getElementById("btnEditar");
    const btnEliminar = document.getElementById("btnEliminar");
    const modoEdicion = document.getElementById("modoEdicion");
    const mensaje = document.getElementById("mensaje");

    const dialogoEliminar = document.getElementById("dialogoEliminar");
    const detalleEliminar = document.getElementById("detalleEliminar");

    // =====================================================
    // INICIALIZACIÓN
    // =====================================================

    function inicializar() {
      cargarFiltroLaboratorios();
      cargarCheckboxesLaboratorios();
      configurarPermisos();
      renderizarTabla();
      configurarEventos();
    }

    function cargarFiltroLaboratorios() {
      laboratorios.forEach(lab => {
        const opcion = document.createElement("option");
        opcion.value = lab;
        opcion.textContent = lab;
        filtroLab.appendChild(opcion);
      });
    }

    function cargarCheckboxesLaboratorios() {
      listaLaboratorios.replaceChildren();

      laboratorios.forEach((lab, indice) => {
        const etiqueta = document.createElement("label");
        etiqueta.className = "opcion-lab";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = lab;
        checkbox.id = "lab-" + indice;
        checkbox.className = "checkbox-laboratorio";

        const texto = document.createElement("span");
        texto.textContent = lab;

        etiqueta.append(checkbox, texto);
        listaLaboratorios.appendChild(etiqueta);
      });
    }

    function configurarPermisos() {
      if (!SOLO_LECTURA) return;

      document.getElementById("avisoLectura").style.display = "block";
      nombreSoftware.disabled = true;

      document.querySelectorAll(".checkbox-laboratorio").forEach(chk => {
        chk.disabled = true;
      });

      btnGuardar.classList.add("oculto");
      btnCancelar.classList.add("oculto");
      btnEditar.classList.add("oculto");
      btnEliminar.classList.add("oculto");
    }

    // =====================================================
    // TABLA, SELECCIÓN Y FILTROS
    // =====================================================

    function renderizarTabla() {
      const laboratorioElegido = filtroLab.value;
      const texto = busqueda.value.trim().toLocaleLowerCase("es");

      const filtrados = softwares.filter(sw => {
        const coincideNombre =
          sw.nombre.toLocaleLowerCase("es").includes(texto);

        const coincideLaboratorio =
          laboratorioElegido === "Todos" ||
          sw.laboratorios.includes(laboratorioElegido);

        return coincideNombre && coincideLaboratorio;
      });

      cuerpoTabla.replaceChildren();

      filtrados.forEach(sw => {
        const fila = document.createElement("tr");
        fila.tabIndex = 0;
        fila.setAttribute("aria-label", "Seleccionar " + sw.nombre);

        if (sw.id === idSeleccionado) {
          fila.classList.add("seleccionada");
          fila.setAttribute("aria-selected", "true");
        }

        const celdaId = document.createElement("td");
        celdaId.textContent = sw.id;

        const celdaNombre = document.createElement("td");
        celdaNombre.textContent = sw.nombre;

        const celdaLabs = document.createElement("td");
        celdaLabs.textContent = sw.laboratorios.length
          ? sw.laboratorios.join(", ")
          : "Sin asignar";

        fila.append(celdaId, celdaNombre, celdaLabs);

        fila.addEventListener("click", () => seleccionarFila(sw.id));

        fila.addEventListener("dblclick", () => {
          seleccionarFila(sw.id);
          cargarSoftwareParaEditar();
        });

        fila.addEventListener("keydown", event => {
          if (event.key === "Enter") {
            seleccionarFila(sw.id);
          }
        });

        cuerpoTabla.appendChild(fila);
      });

      contador.textContent = `Mostrando ${filtrados.length} programas`;
      sinResultados.classList.toggle("oculto", filtrados.length > 0);
    }

    function seleccionarFila(id) {
      idSeleccionado = id;
      renderizarTabla();
    }

    function aplicarFiltros() {
      renderizarTabla();
    }

    function limpiarFiltros() {
      filtroLab.value = "Todos";
      busqueda.value = "";
      renderizarTabla();
    }

    function obtenerSoftwareSeleccionado() {
      return softwares.find(sw => sw.id === idSeleccionado) || null;
    }

    // =====================================================
    // FORMULARIO Y ASIGNACIÓN DE LABORATORIOS
    // =====================================================

    function obtenerLaboratoriosSeleccionados() {
      return [...document.querySelectorAll(".checkbox-laboratorio:checked")]
        .map(chk => chk.value);
    }

    function establecerLaboratoriosSeleccionados(labs) {
      document.querySelectorAll(".checkbox-laboratorio").forEach(chk => {
        chk.checked = Array.isArray(labs) && labs.includes(chk.value);
      });
    }

    function mostrarMensaje(texto, tipo = "info") {
      mensaje.textContent = texto;
      mensaje.className = tipo;
    }

    function limpiarMensaje() {
      mensaje.textContent = "";
      mensaje.className = "";
    }

    function guardarOActualizarSoftware(event) {
      event.preventDefault();

      if (SOLO_LECTURA) {
        mostrarMensaje("Tu usuario tiene permisos de solo lectura.", "error");
        return;
      }

      const nombre = nombreSoftware.value.trim();

      if (!nombre) {
        mostrarMensaje("El nombre del software es obligatorio.", "error");
        nombreSoftware.focus();
        return;
      }

      const laboratoriosSeleccionados = obtenerLaboratoriosSeleccionados();

      // Evitar nombres duplicados, ignorando mayúsculas y minúsculas.
      const duplicado = softwares.some(sw =>
        sw.nombre.toLocaleLowerCase("es") === nombre.toLocaleLowerCase("es") &&
        sw.id !== idEnEdicion
      );

      if (duplicado) {
        mostrarMensaje("Ya existe un software con ese nombre.", "error");
        nombreSoftware.focus();
        return;
      }

      if (idEnEdicion !== null) {
        const software = softwares.find(sw => sw.id === idEnEdicion);

        if (!software) {
          mostrarMensaje("No se encontró el software que deseas editar.", "error");
          return;
        }

        software.nombre = nombre;
        software.laboratorios = laboratoriosSeleccionados;

        mostrarMensaje("Software actualizado correctamente.", "exito");
      } else {
        softwares.push({
          id: siguienteId++,
          nombre: nombre,
          laboratorios: laboratoriosSeleccionados
        });

        mostrarMensaje("Software guardado correctamente.", "exito");
      }

      BitaSys.software.guardar(softwares);
      idSeleccionado = null;
      limpiarFormulario();
      renderizarTabla();
      nombreSoftware.focus();
    }

    function cargarSoftwareParaEditar() {
      if (SOLO_LECTURA) {
        mostrarMensaje("Tu usuario tiene permisos de solo lectura.", "error");
        return;
      }

      const software = obtenerSoftwareSeleccionado();

      if (!software) {
        mostrarMensaje("Selecciona un software de la tabla.", "error");
        return;
      }

      idEnEdicion = software.id;
      nombreSoftware.value = software.nombre;
      establecerLaboratoriosSeleccionados(software.laboratorios);

      btnGuardar.textContent = "Actualizar Software";
      btnGuardar.classList.remove("boton-verde");
      btnGuardar.classList.add("boton-dorado");
      btnCancelar.classList.remove("oculto");

      modoEdicion.textContent = `Modo Edición (ID: ${software.id})`;
      mostrarMensaje("Editando software seleccionado.", "info");

      nombreSoftware.focus();
      nombreSoftware.select();
    }

    function limpiarFormulario() {
      idEnEdicion = null;
      formSoftware.reset();
      establecerLaboratoriosSeleccionados([]);

      btnGuardar.textContent = "Guardar Software";
      btnGuardar.classList.remove("boton-dorado");
      btnGuardar.classList.add("boton-verde");
      btnCancelar.classList.add("oculto");

      modoEdicion.textContent = "";
      limpiarMensaje();
      renderizarTabla();
    }

    // =====================================================
    // ELIMINAR SOFTWARE
    // =====================================================

    function abrirConfirmacionEliminar() {
      if (SOLO_LECTURA) {
        mostrarMensaje("Tu usuario tiene permisos de solo lectura.", "error");
        return;
      }

      const software = obtenerSoftwareSeleccionado();

      if (!software) {
        mostrarMensaje("Selecciona un software de la tabla para eliminar.", "error");
        return;
      }

      idPendienteEliminar = software.id;
      detalleEliminar.replaceChildren();

      const lineaId = document.createElement("div");
      const etiquetaId = document.createElement("strong");
      etiquetaId.textContent = "ID: ";
      lineaId.append(etiquetaId, document.createTextNode(software.id));

      const lineaNombre = document.createElement("div");
      const etiquetaNombre = document.createElement("strong");
      etiquetaNombre.textContent = "Nombre: ";
      lineaNombre.append(etiquetaNombre, document.createTextNode(software.nombre));

      detalleEliminar.append(lineaId, lineaNombre);
      dialogoEliminar.showModal();
    }

    function confirmarEliminar() {
      if (idPendienteEliminar === null) return;

      const software = softwares.find(sw => sw.id === idPendienteEliminar);

      if (!software) {
        cerrarDialogoEliminar();
        mostrarMensaje("No se encontró el software.", "error");
        return;
      }

      const nombre = software.nombre;
      softwares = softwares.filter(sw => sw.id !== idPendienteEliminar);

      if (idEnEdicion === idPendienteEliminar) {
        limpiarFormulario();
      }

      BitaSys.software.guardar(softwares);
      idSeleccionado = null;
      cerrarDialogoEliminar();
      renderizarTabla();
      mostrarMensaje(`Software eliminado: ${nombre}`, "exito");
    }

    function cerrarDialogoEliminar() {
      dialogoEliminar.close();
      idPendienteEliminar = null;
    }

    // =====================================================
    // EVENTOS Y ATAJOS DE TECLADO
    // =====================================================

    function configurarEventos() {
      filtroLab.addEventListener("change", aplicarFiltros);
      busqueda.addEventListener("input", aplicarFiltros);

      document.getElementById("btnLimpiarFiltros")
        .addEventListener("click", limpiarFiltros);

      formSoftware.addEventListener("submit", guardarOActualizarSoftware);
      btnEditar.addEventListener("click", cargarSoftwareParaEditar);
      btnEliminar.addEventListener("click", abrirConfirmacionEliminar);
      btnCancelar.addEventListener("click", limpiarFormulario);

      document.getElementById("btnConfirmarEliminar")
        .addEventListener("click", confirmarEliminar);

      document.getElementById("btnCancelarEliminar")
        .addEventListener("click", cerrarDialogoEliminar);

      dialogoEliminar.addEventListener("click", event => {
        if (event.target === dialogoEliminar) {
          cerrarDialogoEliminar();
        }
      });

      document.getElementById("btnRegresar").addEventListener("click", () => {
        const salir = confirm("¿Deseas regresar al menú principal?");
        if (salir) {
          // Ajusta esta ruta al archivo de tu menú principal.
          window.location.href = "../index.html";
        }
      });

      document.addEventListener("keydown", event => {
        if (event.ctrlKey && event.key.toLowerCase() === "g") {
          event.preventDefault();

          if (!SOLO_LECTURA && btnGuardar.offsetParent !== null) {
            formSoftware.requestSubmit();
          }
        }

        if (event.key === "Escape") {
          if (dialogoEliminar.open) {
            cerrarDialogoEliminar();
          } else if (idEnEdicion !== null) {
            limpiarFormulario();
          }
        }

        if (event.key === "F5") {
          event.preventDefault();
          // En esta demo se actualiza la tabla con los datos en memoria.
          renderizarTabla();
          mostrarMensaje("Tabla actualizada.", "info");
        }
      });
    }

    inicializar();
  
