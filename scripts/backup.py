"""Genera backup consistente con sqlite3.backup y elimina copias locales antiguas.
No equivale a programar automáticamente backups externos.
"""
import os
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

BASE=Path(__file__).resolve().parent.parent
ORIGEN=Path(os.environ.get('BITASYS_DATABASE',str(BASE/'base_datos'/'bitasys.sqlite3')))
DESTINO=Path(os.environ.get('BITASYS_BACKUP_DIR',str(BASE/'base_datos'/'respaldos')))
DIAS=int(os.environ.get('BITASYS_BACKUP_RETENTION_DAYS','30'))

def realizar_backup():
    if not ORIGEN.is_file():raise SystemExit('Aún no hay base de datos: inicia Flask una vez.')
    DESTINO.mkdir(parents=True,exist_ok=True)
    archivo=DESTINO/f"bitasys_{datetime.now():%Y%m%d_%H%M%S}.sqlite3"
    with sqlite3.connect(str(ORIGEN)) as origen,sqlite3.connect(str(archivo)) as destino:
        origen.backup(destino)
    for ruta in DESTINO.glob('bitasys_*.sqlite3'):
        if datetime.fromtimestamp(ruta.stat().st_mtime)<datetime.now()-timedelta(days=DIAS):ruta.unlink()
    print('Respaldo local creado:',archivo)

if __name__=='__main__':realizar_backup()
