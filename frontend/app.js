'use strict';

const API = '/api/tareas';
const ETIQUETAS_ESTADO = { pendiente: 'Pendiente', en_progreso: 'En progreso', completada: 'Completada' };
const $ = (id) => document.getElementById(id);

const form = $('form');
let temporizadorToast;

function mostrarMensaje(texto, esError = false) {
  const toast = $('toast');
  toast.textContent = texto;
  toast.className = esError ? 'toast error' : 'toast';
  toast.hidden = false;
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => { toast.hidden = true; }, 3500);
}

async function llamarApi(url, opciones = {}) {
  const respuesta = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opciones,
  });
  if (respuesta.status === 204) return null;
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    const detalle = Array.isArray(datos.detalles) ? `: ${datos.detalles.join('. ')}` : '';
    throw new Error(`${datos.error || 'Error inesperado'}${detalle}`);
  }
  return datos;
}

function formatearFecha(iso) {
  return new Date(iso).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' });
}

// Validacion del formulario (espejo de las reglas del servidor)
function validarFormulario() {
  const titulo = $('titulo').value.trim();
  const descripcion = $('descripcion').value.trim();
  let valido = true;
  $('err-titulo').textContent = '';
  $('err-descripcion').textContent = '';
  $('titulo').classList.remove('invalid');
  $('descripcion').classList.remove('invalid');
  if (!titulo) {
    $('err-titulo').textContent = 'El titulo es obligatorio';
    $('titulo').classList.add('invalid');
    valido = false;
  } else if (titulo.length > 120) {
    $('err-titulo').textContent = 'El titulo no puede superar 120 caracteres';
    $('titulo').classList.add('invalid');
    valido = false;
  }
  if (descripcion.length > 500) {
    $('err-descripcion').textContent = 'La descripcion no puede superar 500 caracteres';
    $('descripcion').classList.add('invalid');
    valido = false;
  }
  return valido;
}

function limpiarFormulario() {
  form.reset();
  $('id').value = '';
  $('titulo-form').textContent = 'Nueva tarea';
  $('guardar').textContent = 'Crear tarea';
  $('cancelar').hidden = true;
  for (const campo of ['titulo', 'descripcion']) {
    $(`err-${campo}`).textContent = '';
    $(campo).classList.remove('invalid');
  }
}

function editarTarea(tarea) {
  $('id').value = tarea.id;
  $('titulo').value = tarea.titulo;
  $('descripcion').value = tarea.descripcion;
  $('prioridad').value = tarea.prioridad;
  $('estado').value = tarea.estado;
  $('titulo-form').textContent = `Editar tarea #${tarea.id}`;
  $('guardar').textContent = 'Guardar cambios';
  $('cancelar').hidden = false;
  $('titulo').focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Renderizado (siempre con textContent: evita inyeccion de HTML)
function crearElemento(etiqueta, clase, texto) {
  const el = document.createElement(etiqueta);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function renderizarTarea(tarea) {
  const li = crearElemento('li', `task ${tarea.prioridad} ${tarea.estado}`);
  li.dataset.id = tarea.id;

  const cabecera = crearElemento('div', 't-head');
  cabecera.append(crearElemento('h3', 't-title', `#${tarea.id} · ${tarea.titulo}`));
  li.append(cabecera);
  if (tarea.descripcion) li.append(crearElemento('p', 't-desc', tarea.descripcion));

  const insignias = crearElemento('div', 'badges');
  insignias.append(
    crearElemento('span', `badge ${tarea.prioridad}`, `Prioridad ${tarea.prioridad}`),
    crearElemento('span', 'badge', ETIQUETAS_ESTADO[tarea.estado])
  );
  li.append(insignias);

  const pie = crearElemento('div', 't-foot');
  const fecha = crearElemento('time', '', `Creada: ${formatearFecha(tarea.fecha_creacion)}`);
  fecha.dateTime = tarea.fecha_creacion;

  const selector = crearElemento('select');
  selector.setAttribute('aria-label', `Cambiar estado de la tarea ${tarea.id}`);
  for (const [valor, texto] of Object.entries(ETIQUETAS_ESTADO)) {
    const opcion = crearElemento('option', '', texto);
    opcion.value = valor;
    opcion.selected = valor === tarea.estado;
    selector.append(opcion);
  }
  selector.addEventListener('change', () => cambiarEstado(tarea.id, selector.value));

  const botonEditar = crearElemento('button', 'edit', 'Editar');
  botonEditar.type = 'button';
  botonEditar.addEventListener('click', () => editarTarea(tarea));
  const botonEliminar = crearElemento('button', 'danger', 'Eliminar');
  botonEliminar.type = 'button';
  botonEliminar.addEventListener('click', () => eliminarTarea(tarea));

  const botones = crearElemento('div', 'btns');
  botones.append(selector, botonEditar, botonEliminar);
  pie.append(fecha, botones);
  li.append(pie);
  return li;
}

async function cargarTareas() {
  const params = new URLSearchParams();
  if ($('f-estado').value) params.set('estado', $('f-estado').value);
  if ($('f-prioridad').value) params.set('prioridad', $('f-prioridad').value);
  try {
    const tareas = await llamarApi(`${API}${params.size ? `?${params}` : ''}`);
    const lista = $('lista');
    lista.replaceChildren(...tareas.map(renderizarTarea));
    $('vacio').hidden = tareas.length > 0;
    $('contador').textContent = `(${tareas.length})`;
  } catch (err) {
    mostrarMensaje(`No se pudieron cargar las tareas: ${err.message}`, true);
  }
}

async function cambiarEstado(id, estado) {
  try {
    await llamarApi(`${API}/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ estado }) });
    mostrarMensaje(`Estado actualizado a "${ETIQUETAS_ESTADO[estado]}"`);
  } catch (err) {
    mostrarMensaje(err.message, true);
  }
  cargarTareas();
}

async function eliminarTarea(tarea) {
  if (!window.confirm(`¿Eliminar la tarea "${tarea.titulo}"?`)) return;
  try {
    await llamarApi(`${API}/${tarea.id}`, { method: 'DELETE' });
    mostrarMensaje('Tarea eliminada');
    if (Number($('id').value) === tarea.id) limpiarFormulario();
  } catch (err) {
    mostrarMensaje(err.message, true);
  }
  cargarTareas();
}

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  if (!validarFormulario()) return;
  const datos = {
    titulo: $('titulo').value.trim(),
    descripcion: $('descripcion').value.trim(),
    prioridad: $('prioridad').value,
    estado: $('estado').value,
  };
  const id = $('id').value;
  try {
    if (id) {
      await llamarApi(`${API}/${id}`, { method: 'PUT', body: JSON.stringify(datos) });
      mostrarMensaje('Tarea actualizada correctamente');
    } else {
      await llamarApi(API, { method: 'POST', body: JSON.stringify(datos) });
      mostrarMensaje('Tarea creada correctamente');
    }
    limpiarFormulario();
    cargarTareas();
  } catch (err) {
    mostrarMensaje(err.message, true);
  }
});

$('cancelar').addEventListener('click', limpiarFormulario);
$('titulo').addEventListener('input', () => { if ($('titulo').classList.contains('invalid')) validarFormulario(); });
$('f-estado').addEventListener('change', cargarTareas);
$('f-prioridad').addEventListener('change', cargarTareas);

cargarTareas();
