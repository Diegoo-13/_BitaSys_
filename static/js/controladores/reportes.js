(async()=>{
 const $=id=>document.getElementById(id);
 try{
  const datos=await BitaSys.iniciar();
  const admin=['SUPERADMINISTRADOR','ADMINISTRADOR'].includes(datos.usuario.rol);
  if(!admin){$('mensaje').textContent='Solo el personal administrador puede consultar estos reportes.';return;}
  $('fecha').value=new Date().toLocaleDateString('sv-SE');
  $('granularidad').value=datos.preferencias.granularidad||'dia';
  $('area').value=datos.preferencias.area||'';
  if(datos.usuario.rol==='SUPERADMINISTRADOR')$('descargar').style.display='inline-block';
  $('filtro').addEventListener('submit',async e=>{
    e.preventDefault();const valores=Object.fromEntries(new FormData(e.currentTarget));
    try{
      const params=new URLSearchParams(valores);
      const respuesta=await BitaSys.api('/api/reportes?'+params.toString());
      await BitaSys.api('/api/preferencias',{method:'PUT',body:JSON.stringify({granularidad:valores.granularidad,area:valores.area})});
      const tbody=$('resultados');tbody.replaceChildren();
      for(const x of respuesta.registros){const tr=document.createElement('tr');
        [x.hora_inicio,x.laboratorio,(x.nombre||'')+' '+(x.apellido_paterno||''),x.proposito,x.carrera||''].forEach(value=>{
          const td=document.createElement('td');td.textContent=value;tr.append(td);});tbody.append(tr);}
      $('mensaje').textContent='Mostrando '+respuesta.registros.length+' registros. Período: '+respuesta.fecha_inicial+' a '+respuesta.fecha_final_exclusiva+' (exclusivo).';
    }catch(error){$('mensaje').textContent=error.message;$('mensaje').className='aviso error';}
  });
 }catch(e){$('mensaje').textContent=e.message;}
})();
