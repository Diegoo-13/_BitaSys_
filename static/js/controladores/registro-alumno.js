
        // =========================================
        // CONFIGURACIÓN
        // =========================================

        // Se puede cambiar la matrícula por la recibida
        // desde la pantalla anterior.
        const parametros = new URLSearchParams(window.location.search);
        const matricula = parametros.get("matricula") || "1000000001";

        document.getElementById("matriculaTexto").textContent = matricula;

        // Catálogo de demostración.
        // Sustituye estos datos por los de CatalogoFuncion.java.
        const catalogoCarreras = {
            "TIC": [
                "Ingeniería en Desarrollo y Gestión de Software",
                "Ingeniería en Redes Inteligentes y Ciberseguridad",
                "Tecnologías de la Información"
            ],
            "Industrial": [
                "Ingeniería Industrial",
                "Procesos Industriales"
            ],
            "Administracion": [
                "Administración",
                "Desarrollo de Negocios"
            ],
            "Mantenimiento": [
                "Mantenimiento Industrial",
                "Mecatrónica"
            ]
        };

        const area = document.getElementById("area");
        const carrera = document.getElementById("carrera");
        const cuatrimestre = document.getElementById("cuatrimestre");
        const nombre = document.getElementById("nombre");
        const paterno = document.getElementById("paterno");
        const materno = document.getElementById("materno");
        const telefono = document.getElementById("telefono");
        const grupo = document.getElementById("grupo");
        const mensaje = document.getElementById("mensaje");
        const formulario = document.getElementById("formRegistro");

        // =========================================
        // ACTUALIZAR CARRERAS SEGÚN EL ÁREA
        // =========================================

        function actualizarCarreras() {
            const valorAnterior = carrera.value;

            carrera.innerHTML = "";

            const opcionInicial = document.createElement("option");
            opcionInicial.value = "";
            opcionInicial.textContent = "-- Seleccionar --";
            carrera.appendChild(opcionInicial);

            const carreras = area.value
                ? (catalogoCarreras[area.value] || [])
                : Object.values(catalogoCarreras).flat();

            carreras.forEach(function (nombreCarrera) {
                const opcion = document.createElement("option");
                opcion.value = nombreCarrera;
                opcion.textContent = nombreCarrera;
                carrera.appendChild(opcion);
            });

            // No conserva una carrera que no pertenezca al área.
            if ([...carrera.options].some(op => op.value === valorAnterior)) {
                carrera.value = valorAnterior;
            }
        }

        area.addEventListener("change", actualizarCarreras);

        actualizarCarreras();

        // =========================================
        // MENSAJES
        // =========================================

        function mostrarMensaje(texto, exito) {
            mensaje.textContent = texto;
            mensaje.className = "mensaje " + (exito ? "exito" : "error");
        }

        function limpiarMensaje() {
            mensaje.textContent = "";
            mensaje.className = "mensaje";
        }

        // =========================================
        // VALIDACIÓN
        // =========================================

        function validarCampos() {
            if (
                nombre.value.trim() === "" ||
                paterno.value.trim() === "" ||
                grupo.value.trim() === ""
            ) {
                mostrarMensaje(
                    "Completa los campos obligatorios: nombres, apellido paterno y grupo.",
                    false
                );
                return false;
            }

            if (area.value === "" || carrera.value === "") {
                mostrarMensaje("Selecciona un área y una carrera.", false);
                return false;
            }

            if (
                cuatrimestre.value === ""
            ) {
                mostrarMensaje("Selecciona el cuatrimestre.", false);
                return false;
            }

            const tel = telefono.value.trim();

            if (tel !== "" && !/^\d{10}$/.test(tel)) {
                mostrarMensaje("Teléfono: escribe exactamente 10 dígitos numéricos.", false);
                telefono.focus();
                return false;
            }

            return true;
        }

        // =========================================
        // REGISTRAR ALUMNO
        // =========================================

        formulario.addEventListener("submit", function (evento) {
            evento.preventDefault();
            limpiarMensaje();

            if (!validarCampos()) {
                return;
            }

            const alumno = {
                matricula: matricula,
                nombre: nombre.value.trim(),
                apellidoPaterno: paterno.value.trim(),
                apellidoMaterno: materno.value.trim(),
                telefono: telefono.value.trim(),
                area: area.value,
                carrera: carrera.value,
                cuatrimestre: cuatrimestre.value,
                grupo: grupo.value.trim(),
                idRol: 1,
                rol: "ALUMNO"
            };

            try {
                if (!BitaSys.usuarios.registrar(alumno)) {
                    mostrarMensaje('Ya existe un usuario con esta matrícula.', false);
                    return;
                }
                BitaSys.alumnos.agregar(alumno);
                BitaSys.sesion.iniciar(alumno);
                mostrarMensaje('Alumno guardado correctamente. Abriendo BitaSys…', true);
                setTimeout(() => { window.location.href = '../index.html'; }, 650);
            } catch (error) {
                mostrarMensaje('No fue posible guardar el registro.', false);
                console.error(error);
            }
        });

        // =========================================
        // BOTÓN REGRESAR
        // =========================================

        document.getElementById("btnRegresar").addEventListener("click", regresar);

        function regresar() {
            // Si existe una pantalla anterior, intenta volver a ella.
            window.location.href = "acceso-alumno.html";
        }

        // =========================================
        // ATAJOS DE TECLADO
        // =========================================

        const camposTexto = [
            nombre,
            paterno,
            materno,
            telefono,
            grupo
        ];

        camposTexto.forEach(function (campo, indice) {
            campo.addEventListener("keydown", function (evento) {
                if (evento.key === "Enter") {
                    evento.preventDefault();

                    if (indice < camposTexto.length - 1) {
                        camposTexto[indice + 1].focus();
                    } else {
                        formulario.requestSubmit();
                    }
                }
            });
        });

        area.addEventListener("keydown", function (evento) {
            if (evento.key === "Enter") {
                evento.preventDefault();
                carrera.focus();
            }
        });

        carrera.addEventListener("keydown", function (evento) {
            if (evento.key === "Enter") {
                evento.preventDefault();
                cuatrimestre.focus();
            }
        });

        cuatrimestre.addEventListener("keydown", function (evento) {
            if (evento.key === "Enter") {
                evento.preventDefault();
                grupo.focus();
            }
        });

        // Escape regresa a la pantalla anterior.
        document.addEventListener("keydown", function (evento) {
            if (evento.key === "Escape") {
                regresar();
            }
        });

        // Mantiene sincronizado el grupo mostrado en la referencia.
        grupo.addEventListener("input", function () {
            document.getElementById("grupoReferencia").value = grupo.value;
        });
    
