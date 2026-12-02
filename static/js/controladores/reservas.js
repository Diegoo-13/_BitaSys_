(async()=>{
  const $=id=>document.getElementById(id);
  const aviso=(texto,error=false)=>{const m=$('mensaje');m.textContent=texto;m.className='aviso'+(error?' error':'');};
  try{
   await BitaSys.iniciar();
   const fechaActual=new Date().toLocaleDateString('sv-SE');
   $('fecha').min=fechaActual;$('fecha').value=fechaActual;
   BitaSys.laboratorios.todos().forEach(l=>$('laboratorio').add(new Option(l.nombre,l.nombre)));
   const refrescar=async()=>{
      const r=await BitaSys.api('/api/reservas'),body=$('reservas');body.replaceChildren();
      for(const x of r.reservas){const tr=document.createElement('tr');
        [x.nombre_lab,x.fecha,x.hora_inicio+' - '+x.hora_fin,x.estado].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td);});
        const td=document.createElement('td');
        if(x.estado==='CONFIRMADA'){const b=document.createElement('button');b.textContent='Cancelar';b.className='secundario';b.onclick=async()=>{try{await BitaSys.api('/api/reservas/'+x.id+'/cancelar',{method:'POST',body:'{}'});await refrescar();}catch(e){aviso(e.message,true);}};td.append(b);}tr.append(td);body.append(tr);
      }
      const avisos=await BitaSys.api('/api/notificaciones');$('notificaciones').replaceChildren();
      avisos.notificaciones.forEach(x=>{const li=document.createElement('li');li.textContent=x.texto;$('notificaciones').append(li);});
   };
   $('reserva').addEventListener('submit',async e=>{e.preventDefault();
     const datos=Object.fromEntries(new FormData(e.currentTarget));
     try{const r=await BitaSys.api('/api/reservas',{method:'POST',body:JSON.stringify(datos)});aviso(r.mensaje);await refrescar();}catch(error){aviso(error.message,true);}
   });
   await refrescar();
  }catch(e){aviso(e.message,true);}
})();
