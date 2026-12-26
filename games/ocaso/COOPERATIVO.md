# Ocaso: cuentas, amigos y cooperativo en la nube (análisis, 26-12-2026)

**Estado: solo análisis, nada implementado.** Se dejó a medias para seguir más adelante; retomar por «Abierto». Sale de una conversación por voz: confirmar con el usuario antes de programar.

## Qué quiere el usuario
- Quitar el código de sala y el guardado en el navegador. Entrar con Google una vez y seguir dentro las siguientes.
- Lista de amigos y lista de partidas propias.
- Una partida en solitario por jugador (dudó entre una y dos; prefiere una) y otra en cooperativo con amigos.
- Mundo, inventario y demás, en una base de datos.
- Que un mundo cooperativo no dependa de quien lo creó: si nadie lo tiene abierto, cualquiera del grupo lo abre y hace de anfitrión; los demás se unen.
- **Coste cero, también a largo plazo**: el juego es gratis y no habrá servicios de pago ni servidores de juego.

## Planteamiento
- La base de datos guarda estado, amigos e invitaciones. El juego en vivo sigue entre navegadores (`net.ts`, `link.ts`).
- El mundo pertenece al grupo, no al anfitrión.
- Turno de anfitrión: una fila por mundo con quién lo tiene y hasta cuándo, renovada cada pocos segundos. Si caduca, otro la toma. Tomarla debe ser atómico, y guardar debe exigir que el turno siga siendo tuyo: si no, un anfitrión que vuelve de un corte pisa lo nuevo.
- Separar mundo compartido (construcciones, cofres, hora) y una fila por jugador y mundo (inventario, equipo, talentos, posición). El anfitrión manda durante la partida y al guardar escribe la fila de cada uno.
- Consecuencia: el anfitrión puede alterar los datos de los demás. Aceptable entre amigos; no para jugar con desconocidos.

### Autoguardado propuesto (sin confirmar)
- Cada 5 minutos (idea del usuario), solo si hay cambios.
- Además: al amanecer o al dormir todos, al caer un jefe y al terminar una construcción grande.
- Al salir alguien, su fila. Al salir el anfitrión, intento rápido, sin contar con que llegue.
- Conservar la copia local cada 20 s como red de seguridad.

## Supabase o Convex
Inclinación: **Supabase**; el usuario siguió razonando sobre él, pero no lo dio por cerrado. Planes gratuitos consultados el 26-12-2026; volver a mirarlos al retomar.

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
1. ¿El personaje va ligado a cada mundo o se lleva de uno a otro, como en Valheim? **Aquí se paró; el usuario quiso dejarlo pendiente.** Decide las tablas: si viaja, inventario y talentos cuelgan de la cuenta y no del par jugador-mundo.
2. Confirmar Supabase y qué hacer con la pausa semanal.
3. Confirmar una sola partida en solitario y cuántas cooperativas por persona.
4. Confirmar el autoguardado.
5. ¿Se puede jugar sin cuenta o sin conexión? ¿Qué pasa con los mundos que ya están en `localStorage` (importarlos a la cuenta)?
6. Cómo se añaden amigos (nombre, enlace, código) y quién puede invitar, expulsar o borrar un mundo.
7. Medir cuánto ocupa un `Save` avanzado para saber cuántos mundos y cargas caben gratis.
