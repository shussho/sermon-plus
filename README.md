# SerMon Plus

SerMon Plus es una extensión de GNOME Shell para monitorear y administrar servicios
de `systemd`, tareas de `cron`, contenedores Docker y contenedores Podman desde
el panel superior.

Este proyecto es un fork de SerMon: Service Monitor de Paolo Rovelli, con nuevas
funcionalidades y cambios en la interfaz gráfica.

## Información

- Nombre: `SerMon Plus`
- UUID: `sermon-plus@jiotero.github.io`
- Versión: `37`
- Esquema de configuración: `org.gnome.shell.extensions.sermonplus`
- GNOME Shell compatible: `45`, `46`, `47`, `48`, `49`
- Repositorio: https://github.com/jiotero/gnome-shell-extension-sermon-plus
- Proyecto original: https://github.com/rovellipaolo/gnome-shell-extension-sermon

## Funciones

- Lista servicios de `systemd` de sistema y de usuario.
- Permite iniciar, detener, reiniciar, habilitar y deshabilitar servicios.
- Muestra detalles de inicio de servicios en ejecución.
- Lista tareas de `cron`.
- Lista contenedores Docker y Podman.
- Permite iniciar, detener, reiniciar y eliminar contenedores.
- Abre terminales para shell y logs de contenedores Docker.
- Muestra detalles de red de contenedores.
- Permite configurar secciones visibles y cantidad máxima de elementos.

## Ruta de instalación

La extensión debe instalarse en:

```text
~/.local/share/gnome-shell/extensions/sermon-plus@jiotero.github.io
```

En este equipo, la ruta completa es:

```text
/home/jiotero/.local/share/gnome-shell/extensions/sermon-plus@jiotero.github.io
```

## Instalación manual

1. Copiar la carpeta de la extensión a la ruta de instalación:

```bash
mkdir -p ~/.local/share/gnome-shell/extensions
cp -r sermon-plus@jiotero.github.io ~/.local/share/gnome-shell/extensions/
```

2. Compilar los esquemas de configuración:

```bash
glib-compile-schemas ~/.local/share/gnome-shell/extensions/sermon-plus@jiotero.github.io/schemas
```

3. Reiniciar GNOME Shell o cerrar e iniciar sesión nuevamente.

4. Activar la extensión:

```bash
gnome-extensions enable sermon-plus@jiotero.github.io
```

## Configuración

La configuración se puede abrir con:

```bash
gnome-extensions prefs sermon-plus@jiotero.github.io
```

Opciones disponibles:

- Mostrar u ocultar la sección Systemd.
- Mostrar servicios de sistema y/o servicios de usuario.
- Mostrar solo servicios cargados por Systemd.
- Filtrar servicios por lista de prioridad.
- Mostrar u ocultar la sección Cron.
- Mostrar u ocultar la sección Docker.
- Mostrar imágenes Docker además de contenedores.
- Mostrar u ocultar la sección Podman.
- Mostrar imágenes Podman además de contenedores.
- Definir el número máximo de elementos por sección.

## Dependencias

La extensión usa herramientas del sistema según las secciones habilitadas:

- `systemctl` para servicios Systemd.
- `docker` para contenedores e imágenes Docker.
- `podman` para contenedores e imágenes Podman.
- `gnome-terminal` para abrir shell o logs de contenedores.

Algunas acciones de Systemd usan `pkexec`, por lo que pueden solicitar
autenticación.
