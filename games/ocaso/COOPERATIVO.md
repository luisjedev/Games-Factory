# Ocaso: cuentas, amigos y cooperativo en la nube (26-12-2026)

**Estado:** hechas la pantalla de carga y la entrada con Google (`src/cuenta.ts`); Google está activado y abierto a cualquiera, así que el juego pide cuenta; si Supabase no responde (caído o en pausa), deja jugar sin ella. Los mundos siguen en `localStorage`: faltan tablas, amigos y anfitrión rotatorio. Lo de «Abierto» se confirma con el usuario antes de programarlo.

## Supabase
- Proyecto `ocaso`, ref `xjquuizwmhzftsjufgdz`, París. Contraseña de la base en `games/ocaso/.env.local` (fuera de git).
- El navegador lleva la clave pública: **toda tabla nueva nace con RLS y sus reglas**.
- Solo se entra con Google. El cliente OAuth es «Ocaso web», con vuelta a `https://xjquuizwmhzftsjufgdz.supabase.co/auth/v1/callback`; su secreto está solo en el panel de Supabase y lo cambia el usuario.
- Google Cloud: proyecto `ocaso-518917`. Exige la política de privacidad `public/privacidad.html`: **actualizarla al guardar algo nuevo** (mundos en la nube, amigos).
- Vueltas permitidas: `https://games-factory-six.vercel.app/ocaso/**` y `http://localhost:5188/**`. Otro dominio hay que añadirlo.
- **`supabase config push` aplica sin preguntar** y pisa con los valores por defecto todo lo que no diga el `config.toml` (relajó el correo y apagaría Google). Cambiar ajustes en el panel.
- `?test` entra sin cuenta: lo usan el bot y las capturas.

## Decidido (26-12-2026)
- **El personaje va ligado a cada mundo**, no viaja: inventario, equipo y talentos cuelgan del par jugador-mundo.
- **Supabase.** Si se pausa por una semana sin actividad, el usuario lo reactiva a mano: no montar ningún sistema para evitarlo.
- **Partidas por persona: una en solitario y dos en cooperativo.**
- **Autoguardado**: el de abajo.
- **Entrada**: pantalla de carga con imagen y anillo; al terminar, el menú, o directamente Google si no hay sesión en ese navegador.

## Qué quiere el usuario
- Quitar el código de sala y el guardado en el navegador. Entrar con Google una vez y seguir dentro las siguientes.
- Lista de amigos y lista de partidas propias.
- Mundo, inventario y demás, en una base de datos.
- Que un mundo cooperativo no dependa de quien lo creó: si nadie lo tiene abierto, cualquiera del grupo lo abre y hace de anfitrión; los demás se unen.
- **Coste cero, también a largo plazo**: el juego es gratis y no habrá servicios de pago ni servidores de juego.

## Planteamiento
- La base de datos guarda estado, amigos e invitaciones. El juego en vivo sigue entre navegadores (`net.ts`, `link.ts`).
- El mundo pertenece al grupo, no al anfitrión.
- Turno de anfitrión: una fila por mundo con quién lo tiene y hasta cuándo, renovada cada pocos segundos. Si caduca, otro la toma. Tomarla debe ser atómico, y guardar debe exigir que el turno siga siendo tuyo: si no, un anfitrión que vuelve de un corte pisa lo nuevo.
- Separar mundo compartido (construcciones, cofres, hora) y una fila por jugador y mundo (inventario, equipo, talentos, posición). El anfitrión manda durante la partida y al guardar escribe la fila de cada uno.
- Consecuencia: el anfitrión puede alterar los datos de los demás. Aceptable entre amigos; no para jugar con desconocidos.

### Autoguardado
- Cada 5 minutos (idea del usuario), solo si hay cambios.
- Además: al amanecer o al dormir todos, al caer un jefe y al terminar una construcción grande.
- Al salir alguien, su fila. Al salir el anfitrión, intento rápido, sin contar con que llegue.
- Conservar la copia local cada 20 s como red de seguridad.

## Supabase o Convex
Elegido: **Supabase**. Planes gratuitos consultados el 26-12-2026; volver a mirarlos al retomar.

| | Supabase | Convex |
|---|---|---|
| Base de datos | 500 MB por proyecto | 0,5 GB |
| Tráfico al mes | 5 GB de salida | 1 GB de lectura y escritura en la base, y 1 GB de salida |
| Otros topes | 50.000 usuarios activos al mes | 1.000.000 de llamadas al mes |
| Al pasarse | Aviso y periodo de gracia | Tope fijo, sin factura |
| Pega | **Se pausa tras 1 semana sin actividad** | El tráfico de base se agota antes |
| A favor | Google incluido, Postgres | Reactivo, cómodo para amigos y presencia |

Fuentes: <https://supabase.com/pricing>, <https://docs.convex.dev/production/state/limits>.

## Cómo está hoy el código
- `main.ts`: los mundos van a `localStorage` (`ocaso-mundo-<id>`), cada 20 s, en pausa y al salir. Solo guarda el anfitrión.
- `save.ts`: `Save` ya lleva `land` aparte de `players`, así que partirlo en filas es directo. `readSave` valida: usarlo también con lo que llegue de la nube.
- `net.ts`: al invitado se le reconoce por una clave secreta de su navegador (`ocaso-clave`), pero **el anfitrión se guarda siempre como `HOST_KEY` ('anfitrion')**. Si hoy otro abre el mismo mundo, recibe el personaje del anfitrión anterior. Para rotar de anfitrión, todos deben ir por el id de su cuenta.
- `link.ts`: PeerJS y código de 5 letras. El código puede seguir por dentro: el anfitrión lo publica en la fila del mundo y los amigos entran sin verlo.

## Fuera del primer MVP
Buscador de grupo, mazmorras y raids con desconocidos. Sin servidor, si se va el anfitrión se cae la partida para todos; evitarlo pide migrar de anfitrión en vivo, que es complejo.

## Abierto
1. ¿Se puede jugar sin cuenta o sin conexión? ¿Qué pasa con los mundos que ya están en `localStorage` (importarlos a la cuenta)?
2. Cómo se añaden amigos (nombre, enlace, código) y quién puede invitar, expulsar o borrar un mundo.
3. Medir cuánto ocupa un `Save` avanzado para saber cuántos mundos y cargas caben gratis.
