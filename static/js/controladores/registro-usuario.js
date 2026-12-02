
    // Catálogos de ejemplo. Sustituir por los datos reales del sistema.
    const catalogos = {
      "Tecnologías de la Información": [
        "Desarrollo de Software",
        "Infraestructura de Redes Digitales"
      ],
      "Industrial": [
        "Procesos Industriales",
        "Mantenimiento Industrial"
      ],
      "Económico-Administrativa": [
        "Administración",
        "Contaduría"
      ]
    };

    const formulario = document.getElementById("formulario");
    const rol = document.getElementById("rol");
    const camposAlumno = document.getElementById("camposAlumno");
    const area = document.getElementById("area");
    const carrera = document.getElementById("carrera");
    const cuatrimestre = document.getElementById("cuatrimestre");
    const mensaje = document.getElementById("mensaje");

    const nombre = document.getElementById("nombre");
    const paterno = document.getElementById("paterno");
    const materno = document.getElementById("materno");
    const telefono = document.getElementById("telefono");
    const matricula = document.getElementById("matricula");
    const grupo = document.getElementById("grupo");

    function mostrarMensaje(texto, tipo = "error") {
      mensaje.textContent = texto;
      mensaje.className = tipo;
    }

    function limpiarMensaje() {
      mensaje.textContent = "";
      mensaje.className = "";
    }

    // Acepta letras, espacios y caracteres acentuados.
    function filtrarLetras(campo) {
      campo.addEventListener("input", () => {
        const inicio = campo.selectionStart;
        const valorAnterior = campo.value;
        campo.value = campo.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚüÜñÑ\s]/g, "");

        if (campo.value !== valorAnterior) {
          const posicion = Math.max(0, inicio - 1);
          campo.setSelectionRange(posicion, posicion);
        }
      });
    }

    [nombre, paterno, materno].forEach(filtrarLetras);

    // Matrícula: únicamente números y máximo 10 dígitos.
    matricula.addEventListener("input", () => {
      matricula.value = matricula.value.replace(/\D/g, "").slice(0, 10);
    });

    // Teléfono: opcional, únicamente números y máximo 10 dígitos.
    telefono.addEventListener("input", () => {
      telefono.value = telefono.value.replace(/\D/g, "").slice(0, 10);
    });

    // Cargar las áreas del catálogo de demostración.
    Object.keys(catalogos).forEach(nombreArea => {
      const opcion = document.createElement("option");
      opcion.value = nombreArea;
      opcion.textContent = nombreArea;
      area.appendChild(opcion);
    });

    // Cargar los cuatrimestres.
    for (let i = 1; i <= 10; i++) {
      const opcion = document.createElement("option");
      opcion.value = String(i);
      opcion.textContent = i + "° cuatrimestre";
      cuatrimestre.appendChild(opcion);
    }

    // Filtrar carreras de acuerdo con el área seleccionada.
    function actualizarCarreras() {
      carrera.replaceChildren();

      const inicial = document.createElement("option");
      inicial.value = "";
      inicial.textContent = "-- Selecciona una carrera --";
      carrera.appendChild(inicial);

      const carrerasDisponibles = catalogos[area.value] || [];

      carrerasDisponibles.forEach(nombreCarrera => {
        const opcion = document.createElement("option");
        opcion.value = nombreCarrera;
        opcion.textContent = nombreCarrera;
        carrera.appendChild(opcion);
      });
    }

    area.addEventListener("change", () => {
      actualizarCarreras();
      limpiarMensaje();
    });

    // Mostrar los datos académicos solamente para el rol ALUMNO.
    function actualizarVisibilidad() {
      const esAlumno = rol.value === "ALUMNO";

      camposAlumno.classList.toggle("oculto", !esAlumno);

      [area, carrera, cuatrimestre, grupo].forEach(campo => {
        campo.required = esAlumno;
      });

      limpiarMensaje();
    }

    rol.addEventListener("change", actualizarVisibilidad);

    // Validación y registro de demostración.
    formulario.addEventListener("submit", async event => {
      event.preventDefault();
      limpiarMensaje();

      if (!nombre.value.trim() || !paterno.value.trim() ||
          !matricula.value.trim()) {
        mostrarMensaje("Completa los campos obligatorios.");
        return;
      }

      if (!/^\d{10}$/.test(matricula.value)) {
        mostrarMensaje("La matrícula debe tener exactamente 10 dígitos.");
        matricula.focus();
        return;
      }

      if (telefono.value && !/^\d{10}$/.test(telefono.value)) {
        mostrarMensaje("El teléfono debe tener exactamente 10 dígitos.");
        telefono.focus();
        return;
      }

      const esAlumno = rol.value === "ALUMNO";

      if (esAlumno) {
        if (!area.value) {
          mostrarMensaje("Selecciona un área académica.");
          area.focus();
          return;
        }

        if (!carrera.value) {
          mostrarMensaje("Selecciona una carrera.");
          carrera.focus();
          return;
        }

        if (!cuatrimestre.value) {
          mostrarMensaje("Selecciona un cuatrimestre.");
          cuatrimestre.focus();
          return;
        }

        if (!grupo.value.trim()) {
          mostrarMensaje("El grupo es obligatorio para alumnos.");
          grupo.focus();
          return;
        }
      }

      // Objeto de ejemplo con los datos capturados.
      const nuevoUsuario = {
        matricula: matricula.value,
        nombre: nombre.value.trim(),
        apellidoPaterno: paterno.value.trim(),
        apellidoMaterno: materno.value.trim(),
        telefono: telefono.value,
        rol: rol.value,
        ...(esAlumno ? {
          area: area.value,
          carrera: carrera.value,
          cuatrimestre: cuatrimestre.value,
          grupo: grupo.value.trim().toUpperCase()
        } : {})
      };

      if (!BitaSys.usuarios.registrar(nuevoUsuario)) {
        mostrarMensaje('Ya existe un usuario con esa matrícula.');
        return;
      }
      mostrarMensaje('Guardando…', 'exito');
      try {
        await BitaSys.pendientes();          // espera la respuesta REAL del servidor
      } catch (error) {
        document.getElementById('avisoServidor')?.remove();
        await BitaSys.actualizar().catch(() => {});   // descarta el alta que no se guardó
        mostrarMensaje('No se pudo registrar al usuario: ' + error.message);
        return;
      }
      mostrarMensaje('Usuario registrado correctamente. Regresando al listado…', 'exito');
      setTimeout(() => { window.location.href = 'usuarios.html'; }, 700);
    });

    // Cancelar limpia el formulario.
    document.getElementById("btnCancelar").addEventListener("click", () => {
      formulario.reset();
      actualizarCarreras();
      actualizarVisibilidad();
      limpiarMensaje();
    });

    // Solo un Super Administrador puede crear otro Super Administrador.
    if (BitaSys.sesion.actual()?.rol !== 'SUPERADMINISTRADOR') {
      rol.querySelector('option[value="SUPERADMINISTRADOR"]')?.remove();
    }

    // Estado inicial.
    actualizarCarreras();
    actualizarVisibilidad();
  
