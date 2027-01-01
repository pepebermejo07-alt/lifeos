# LifeOS · Guía

## Cómo funciona (versión 2)

- **Empieza en blanco.** El asistente *Preparar 2027* (en Hoy o Ajustes) te pide tus facciones, qué módulos quieres, tu horario, tus objetivos, hábitos, rutinas y dieta. Nada viene puesto.
- **Pausa hasta la fecha de inicio** (por defecto, domingo 3 de enero de 2027): sin plan, sin avisos y sin bloqueos.
- **Cada domingo, a la hora que elijas, planificas la semana**: balance de la anterior, exámenes y entregas, cómo de cargado está cada día (libre, normal o lleno, más planes fijos y noches fuera), foco y qué aparcar. La app propone la semana y tú la apruebas. Sin semana aprobada no hay avisos; si no la planificas, el móvil se bloquea el domingo desde las 21:00 y entre semana desde las 12:00.
- **Modo examen**: 2 días antes de un examen (configurable) el estudio manda y se recortan entreno, proyectos y aptitud.
- **Salud**: rutinas propias con registro de series y pesos, mejores marcas e historial (más los entrenos de Whoop). Nutrición con foto de cada comida, dieta con horarios, proteína y agua.
- **Diseño**: claro, oscuro o automático, color de acento y qué tarjetas salen en Hoy y en qué orden (Ajustes → Apariencia).

### Opcional: estimar calorías desde la foto (IA)

1. Crea una clave en **console.anthropic.com** → *API Keys* (pago por uso, independiente de cualquier suscripción). Pon un límite de gasto bajo en *Billing*.
2. En Vercel → *Environment Variables* añade `ANTHROPIC_API_KEY` con esa clave → **Redeploy**.
3. Al hacer la foto de una comida, la app propondrá calorías y macros. Puedes corregirlas antes de guardar. También puede leer la foto de tu dieta y crear las comidas con sus horas.

Las fotos se guardan en tu Supabase, en un almacenamiento privado que se crea solo la primera vez.

---

# Instalación

Tiempo: unos 30–40 minutos, una sola vez. Los pasos 1 a 4 se hacen **desde el ordenador** (una vez). En el iPhone solo haces el 5 (instalarla), el 6 (bloqueo) y el 9 (Siri). Después no vuelves a tocar el ordenador.
Todo queda en **cuentas tuyas** (GitHub, Supabase y Vercel, gratis para uso personal). Nada depende de Anthropic.

---

## 1. Subir el código a GitHub (5 min)

1. Crea una cuenta en **github.com** (o entra con la tuya).
2. Arriba a la derecha: **+ → New repository**. Nombre: `lifeos`. Marca **Private**. Pulsa **Create repository**.
3. En la página que aparece, pulsa **uploading an existing file**.
4. Descomprime el zip y **arrastra todo el contenido de la carpeta `lifeos`** (las carpetas `api`, `public`, `supabase` y los archivos sueltos). No arrastres la carpeta entera, sino lo que hay dentro.
5. Pulsa **Commit changes**.

## 2. Crear la base de datos en Supabase (5 min)

1. Crea una cuenta en **supabase.com** → **New project**. Nombre: `lifeos`. Región: **West EU (Ireland)** o **Central EU (Frankfurt)**. Inventa una contraseña de base de datos y guárdala.
2. Cuando termine de crearse, abre **SQL Editor** (menú izquierdo) → **New query**.
3. Abre el archivo `supabase/schema.sql`, copia todo, pégalo y pulsa **Run**. Debe decir *Success*.
4. Ve a **Project Settings → API** (o **Data API** / **API Keys**) y apunta:
   - **Project URL** (algo como `https://abcd.supabase.co`)
   - La clave **service_role** (secreta: no la compartas con nadie)

## 3. Publicar la app en Vercel (5 min)

1. Crea una cuenta en **vercel.com** con **Continue with GitHub**.
2. **Add New… → Project** → elige `lifeos` → **Import**.
3. Despliega **Environment Variables** y añade:
   | Nombre | Valor |
   |---|---|
   | `SUPABASE_URL` | la Project URL de Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | la clave service_role |
4. Pulsa **Deploy**. Al acabar tendrás una dirección tipo `https://lifeos-tunombre.vercel.app`. Esa es tu app.

## 4. Activar notificaciones y el reloj de cada minuto (5 min)

1. Abre `https://TU-APP.vercel.app/api/setup`. Verás una lista de comprobación y **tres claves nuevas**: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `CRON_SECRET`.
2. En Vercel: **Settings → Environment Variables**, añade esas tres tal cual.
3. **Deployments** → en el último, menú **⋯ → Redeploy**.
4. Abre `https://TU-APP.vercel.app/api/setup?key=TU_CRON_SECRET` (con tu CRON_SECRET). Abajo aparece una línea que empieza por `select cron.schedule(...)`.
5. Cópiala, ve a Supabase → **SQL Editor** → pégala → **Run**.
   Desde ese momento, cada minuto el servidor revisa tu día y te avisa de lo que toca.

## 5. Instalarla en el iPhone (3 min)

1. En el iPhone, abre **Safari** (tiene que ser Safari) y entra en `https://TU-APP.vercel.app`.
2. **Compartir → Añadir a pantalla de inicio**.
3. Ábrela **desde el icono** (no desde Safari) y pulsa **Soy Pepe · cargar mi configuración**.
4. **Ajustes → Avisos en este iPhone → Activar** y acepta el permiso. Te llegará un aviso de bienvenida.

> Las notificaciones de iPhone solo funcionan con la app abierta desde el icono de la pantalla de inicio.

## 6. El bloqueo con Atajos (5 min)

La app te da las dos URL exactas en **Ajustes → Atajos de iOS**. En el iPhone:

1. App **Atajos → Automatización → + → App**.
2. Elige las apps que quieres bloquear (Instagram, TikTok, X, YouTube… o todas menos Teléfono, Mensajes, Mapas y la propia LifeOS).
3. Marca **Se abre** y **Ejecutar inmediatamente** (sin preguntar). Siguiente.
4. Acción **Obtener contenido de URL** → pega la *URL de comprobación* (acaba en `&app=`; añade el nombre de la app, p. ej. `Instagram`).
5. Acción **Si** → *Contenido de URL* **contiene** `LOCKED`.
6. Dentro del *Si*: acción **Abrir URL** → pega la *URL de desbloqueo*.
7. Guarda.

Cuando estés bloqueado, al abrir esas apps saltará la pantalla de bloqueo con los motivos. Para salir: hazlo (botón *Ya lo he hecho* o *Hito cumplido*) o **justifícalo** con una excusa de al menos 20 caracteres. Las excusas quedan registradas y aparecen en el balance del domingo.

**Qué bloquea** (todo se cambia en Ajustes → Bloqueo):
- Un bloque **crítico** sin marcar 30 min después de terminar (despertar, entreno, estudio de examen, voluntariado, cierre del día).
- Un hito marcado como **«Bloquea»** que se pasa de fecha (en Mi 2027 → Próximos hitos; de inicio ninguno bloquea).
- El **balance del domingo** sin hacer a partir de las 21:00.
- Una semana por debajo del **60 %** a partir del jueves.
- Más de **40 aperturas** al día de las apps vigiladas. Si vigilas todas las apps, sube este número.
- El bloqueo empieza el **7 de enero**. Antes es un ensayo: avisos sí, bloqueo no.

## 7. Whoop (opcional, 10 min)

1. Entra en **developer.whoop.com** con tu cuenta de Whoop → **Create App** (o *Create Team* si te lo pide primero).
2. **Redirect URL**: `https://TU-APP.vercel.app/api/whoop/callback` (también aparece en `/api/setup`).
3. Marca todos los permisos de lectura (recovery, cycles, sleep, workout, profile, body measurement) y *offline*.
4. Copia **Client ID** y **Client Secret** → Vercel → variables `WHOOP_CLIENT_ID` y `WHOOP_CLIENT_SECRET` → **Redeploy**.
5. En la app: **Ajustes → Whoop → Conectar**.

Con Whoop conectado:
- Los entrenos de Whoop (y los de Strava, si Strava está sincronizado con Whoop) se registran solos: marcan el entreno del plan o cuentan como extra, y aparecen en Semana.
- Si la recuperación sale **roja**, el entreno pasa a suave y duermes 15 min más.
- Si te dormiste después de las 3:00, el día entra en **modo post-fiesta** automáticamente.

## 7b. Otras apps (opcional, 2–10 min cada una)

En **Ajustes → Conexiones** cada app tiene sus pasos dentro. Resumen:

| Área | App | Qué necesitas | Qué hace en LifeOS |
|---|---|---|---|
| Investigación | Zotero | User ID + clave de solo lectura | Papers guardados por semana |
| Proyectos | GitHub | Usuario (token opcional) | Commits por semana |
| Entreno | Strava | STRAVA_CLIENT_ID/SECRET en Vercel y suscripción | Km corriendo y en bici (el coach IA no los ve) |
| Finanzas | Banco (Revolut…) | EB_APP_ID y EB_PRIVATE_KEY de Enable Banking en Vercel | Saldo y gasto diario, solo lectura, 90 días |
| Inversión | Trading 212 | API key + secret de solo lectura | Valor de la cartera |
| Cualquiera | Atajos | Nada | Gastos con Apple Pay, mindfulness de Salud… |

Las claves van a tu servidor y se guardan en el Storage privado de tu Supabase (`conns/<tu ID>.json`); no vuelven al móvil.
Con una app conectada, al crear un objetivo salen ideas con seguimiento automático, y un hábito puede marcarse solo.

Lectura y enfoque no necesitan otra app: están dentro de LifeOS (Hoy → Lectura y Enfoque, o 2027 → Biblioteca).

## 7b2. Programas, cartera y entreno

- **2027 → Programas**: planes que añades tú y que meten bloques en tu día:
  - Plan de carrera: lee tus carreras de Whoop y ajusta el volumen cada semana; con la recuperación en rojo o en semana de exámenes lo suaviza.
  - Reto de lectura: un libro con fecha o uno al mes, repartido en páginas o capítulos.
  - Publicar cada semana: reparte las sesiones antes del día de publicar.
  - Ayuno: sin cena o ventana de comidas; puedes apuntar si te lo saltas.
  - Repaso espaciado: cada tema vuelve a 1, 3, 7, 16 y 35 días.
  - Personas: te recuerda a quién llamar o escribir cada X días.
- **2027 → Cartera**: tus posiciones con precios que se actualizan cada hora (Yahoo Finance y CoinGecko, sin claves). Si un valor no tiene precio, ponlo a mano. Solo datos, no es consejo de inversión.
- **Salud → Entreno**: músculos trabajados en la semana, sugerencias de progresión, banco de ejercicios (puedes importar una base) y plan B si no puedes ir al gym.
- **Salud → Nutrición**: guarda dietas con nombre y cambia entre ellas.
- **Modo dormir** (Ajustes → Bloqueo): bloquea las redes antes de acostarte. En Atajos hay una receta para que la alarma se ponga sola con tu hora de mañana.
- **Ajustes → Apariencia → Foto de fondo**: tu foto detrás de todo, con tarjetas de cristal.

## 7b3. Control, notas, agenda, dinero y cuerpo

- **Borrador del domingo**: en el paso «¿Cómo va cada día?» LifeOS te propone la semana (entrevistas, viajes, días que se te caen, cosas que vas sobrado). «Aplicar cargas sugeridas» las pone de golpe; con clave de IA, «Mejorar con IA» lo reescribe.
- **No cabe todo**: en la propuesta te avisa de los días en que algo no ha entrado.
- **Por qué está aquí**: abre cualquier bloque de Hoy y verás de dónde sale.
- **Tus patrones** (Evolución): qué día cumples menos, qué bloque se te cae siempre el mismo día (con botón para quitarlo ese día) y qué excusa repites.
- **Notas** (2027 → Notas): cada asignatura con sus porcentajes y tu objetivo. Te dice qué necesitas en lo que queda. «Simulacro de examen» abre el foco con la duración real y al acabar te pones nota.
- **Agenda** (2027 → Agenda): escribe en Hoy «entrevista con X el jueves a las 10», «delegar a Marta: …» o «regalo para mamá: …». Las entrevistas traen preparación el día antes; al acabar una reunión te pregunta si hay algo nuevo. Los viajes ponen el modo viaje, la rutina de hotel y la maleta el día antes.
- **Movimientos periódicos** (Cartera): aportaciones, ahorro, ingresos o pagos fijos. El día que toca aparece en Hoy; al marcarlo se apunta y, si es una aportación, se suma a la posición.
- **Cuerpo** (Salud → Cuerpo): apunta tu peso, altura y peso objetivo. IMC, ritmo por semana y fecha estimada.
- **Sueño**: 14 noches contra tu objetivo, deuda, regularidad de la hora de acostarte y pasos.
- **Salgo**: marca «Salgo» en el día al planificar. Hora de volver en Ajustes → Bloqueo.
- **Logros y «vas sobrado»** (2027): discretos. Si llevas semanas cumpliendo, te propone subir el listón.

## 7b4. Empezar antes de las clases

- **Ajustes → Planificación → Empieza el**: el día que LifeOS empieza a medir (por ejemplo, el 1 de enero).
- **Clases**: tienen su propia fecha (la del cuatrimestre). Hasta entonces no salen ni clases ni trayectos.
- **Ajustes → Despertar y sueño → Horario de sueño desde**: hasta ese día el despertar es libre (a la hora que pongas), sin bloqueo nocturno y sin contar.
- Los exámenes salen siempre, aunque sean antes de que empiecen las clases.
- Unos días antes de empezar, en Hoy aparece «Planificar desde el…» para dejar la primera semana lista.
- **Trayectos**: no hay ninguno salvo que pongas minutos en Ajustes. Las comidas solo aparecen si usas Nutrición.
- **Hoy**: «Elegir qué ver aquí», al final de Hoy, para dejar solo lo que mires cada día.

## 7b5. Cambios de horario y hábitos de todos los días

- **Un día suelto**: abre la clase en Hoy → «Hoy no hay» o «Cambia de hora». O escríbelo: «hoy no hay clase de Legal English», «el martes no hay clases», «la clase de Técnicas de hoy pasa a las 12». Solo cambia ese día.
- **Cambio para todo el cuatrimestre**: Ajustes → Horario → toca el cuatrimestre y edita las clases.
- **Curso nuevo (septiembre)**: Ajustes → Horario → «Nuevo cuatrimestre o curso», con sus fechas y clases. O «Duplicar para otro cuatrimestre» desde uno que ya tengas.
- **Hábitos que no fallan nunca**: Ajustes → Hábitos → Editar → «También en exámenes y días cargados».

## 7b6. Calendario oficial 2027

- Festivos de la Comunidad de Madrid (Decreto 82/2026, BOCM 1-10-2026) y los dos locales de la ciudad (San Isidro, 15 de mayo; La Almudena, 9 de noviembre).
- Calendario académico de Comillas 2026-27: vacaciones de Navidad y Semana Santa, exámenes, 15 de febrero y 30 de abril sin clase, inicio del curso 2027-28 el 1 de septiembre.
- Santos y fechas señaladas (no festivos): Ceniza, Ramos, Resurrección, San Juan, San Ignacio, etc.
- Los festivos quitan las clases y el día pasa a modo libre. Se ven en Hoy, en la tira de días, al planificar el domingo y en Semana → Festivos y fechas.
- Ajustes → Calendario oficial para apagar cada parte.

## 7b7. Lo importante y mover bloques

- **Lo importante de hoy**: por la mañana, «Si solo haces una cosa hoy» → elige una. O abre un bloque → «Hacerlo lo importante». Sale marcado en el plan y arriba en Hoy.
- **Mover sin rehacer el plan**: abre un bloque → «Más tarde» (al siguiente hueco libre), «A otra hora» o, en tareas, «Mañana». «Donde estaba» lo devuelve. Los avisos siguen la nueva hora.

## 7b8. Tu rutina de gym y hábitos a tu manera

- **Pegar la rutina**: Salud → Entreno → «Pegar mi rutina». Escribe cada día y debajo sus ejercicios («Lunes: espalda y bíceps», «Martes y viernes: pecho y tríceps», «Miércoles: descanso»). Crea las rutinas y te las pone en esos días.
- **Hora del gym**: en Entreno, «Prefiero entrenar» (mañana o tarde) o una hora fija.
- **Hábitos con su momento**: al crear o editar un hábito, «Cuándo» (donde encaje, por la mañana, por la tarde) o una hora fija.
- **Escribiéndolo**: «café 15 min todas las mañanas», «meditar 10 min cada noche», «recado a las 17 toda la semana», «inglés a las 19 del 5 al 9 de febrero».

## 7b9. Lugares, trayectos y suplementos

- **Lugares** (Ajustes → Lugares): nombre, dirección y lo que tardas en ir y en volver. Úsalos en un bloque fijo (voluntariado), en el cuatrimestre (dónde son las clases) y en Entreno (tu gimnasio). LifeOS pone la ida y la vuelta y no te mete nada encima. «Cómo llegar» abre Mapas.
- Al escribir, «… a las 21:30 en Voluntariado» usa ese lugar.
- **Duración del gym**: si la rutina no dice minutos, se calcula con tus series (4x8…), descansos y calentamiento, y se suma la ida y vuelta de tu gimnasio.
- **Hábitos**: siempre dices cuánto duran. Si escribes «meditar todos los días» sin minutos, te lo pregunta.
- **Suplementos** (Salud → Cuerpo): qué, cuánto y cuándo (al levantarte, con una comida, antes o después del gym, antes de dormir o a una hora). Cada uno tiene su aviso y se marca. O escribe «creatina 5 g cada mañana».

## 7b10. El cielo, suplementos y «Cambiar por…»

- **Hoy es un cielo.** Los colores siguen la salida y la puesta de sol de Madrid de ese día. El sol o la luna recorre tu jornada, y las marcas finas son lo principal del día. Toca el arco para ir a ese bloque.
- **Suplementos** (Salud → Cuerpo). Contestas tu fecha de nacimiento y tres preguntas de salud, y ves qué sirve, cuánto y cuándo, con fuentes. Con menos de 18 años, enfermedad o medicación no se proponen cantidades. Cada 4 semanas se revisa. No sustituye a un médico.
- **Qué no juntar.** Si apuntas un café como hábito, la creatina se mueve sola para quedar a una hora de distancia. El hierro, a dos horas del café, el té y los lácteos. Si fijaste tú la hora, solo te aviso. También te digo si un café cae tarde para tu sueño.
- **Cambiar por…** (abre un bloque). Otra forma de hacerlo que cuenta igual: rutina en casa u hotel, estudio corto, cinco páginas…
- **Tengo hambre** (Salud → Nutrición). Opciones rápidas ordenadas según la proteína que llevas.
- **Dieta para unos días** (Mis dietas → Unos días). Al terminar vuelve la de siempre.
- **Cuánto te importa cada área** (Ajustes → Facciones → Editar). A tope: aguanta exámenes y días cargados. Suave: nunca bloquea el móvil.

## 7b11. Recordatorios

Escribe en Hoy o dile a Siri «recuérdame llamar al banco mañana a las 10», «avísame en 20 minutos de sacar la pizza», «recuérdame pagar el alquiler el 1 de cada mes a las 10». Te llega un aviso a esa hora, una vez o repetido. No ocupan hueco, no cuentan en tu porcentaje y no bloquean el móvil. Puedes posponerlos una hora. Los ves todos en 2027 → Agenda. Para que suenen, los avisos tienen que estar activados en ese dispositivo.

## 7b12. Tu gran objetivo, en Hoy

Baja en Hoy y verás las seis métricas de Healthspan que Whoop manda solas, lo que más te acerca hoy y tus datos del día. Las nueve están en 2027, dentro del objetivo. Toca una para ver su evolución. VO₂ máx y masa magra se apuntan a mano, porque Whoop no las comparte con otras apps. Las metas se cambian en «Metas».

## 7b13. Pegar mi configuración

En Hoy (antes de empezar) o en Ajustes, «Pegar mi configuración»: pegas el texto y quedan puestos objetivos, rutinas, hábitos, horario y comidas. Al crear un objetivo que se repite, elige los días y los minutos ahí mismo: el hábito o el gym se crean solos.

### 7b14. Entreno, estudio y artículo a tu medida

- **Ejercicios con peso**: escribe «Press banca 3x8-10 40 kg». Al registrar la sesión sale ese peso; si llegas al tope de repeticiones en todas las series, la siguiente vez te sube el peso.
- **Día perdido**: la rutina que no hiciste pasa, con su nombre, al siguiente día libre de la semana, dentro del horario del gimnasio.
- **Repaso de clase**: cada mañana, las asignaturas del día anterior. 30 minutos de base, entre 15 y 60 según tus notas.
- **Bloqueo solo por tus hábitos críticos**: Ajustes, Bloqueo. Si a la hora elegida no están hechos, las apps que vigilas se bloquean.
- **Artículo semanal**: en Programas puedes poner el día de cada paso, por ejemplo «Escribir 90 miércoles».

- **Libro del mes**: escribe en Hoy «libro Sapiens 450 páginas». Reparte las páginas hasta fin de mes: más en días libres, menos con muchas clases o exámenes cerca, nada el día del examen. Si acabas antes, el siguiente tiene hasta el final del mes que viene.
- **Algo que dura un tiempo**: «pádel los martes a las 19 durante 6 semanas», «meditar 10 min cada día hasta el 30 de marzo». Al llegar la fecha desaparece solo.
- **Pesos**: al marcar el gimnasio como hecho se abre la hoja de series. Con eso te dice si subir, repetir o bajar.
- **Mi dinero**: los saldos de tus cuentas, que actualizas en un paso. Las aportaciones que hace el banco solo se apuntan solas.
- **Bloqueo en el iPad**: crea en el iPad la misma automatización de Atajos que en el iPhone.
- **Sueño**: con «Dormir lo que pida Whoop», la hora de acostarte sale de las horas que necesitas según Whoop.
- **Ducha y cambiarte**: en Salud, Entreno, pones los minutos y se reservan al volver.
- **Mapa del cuerpo y fuerza**: en Salud, Entreno, ves qué músculos llevas trabajados esta semana y cómo sube tu fuerza en cada ejercicio.
- **Solo lo básico**: en Ajustes, Planificación, pones hasta qué día quieres solo lo mínimo (sin gimnasio, estudio, comidas ni bloqueos).
- **Misa**: domingos y días de precepto en San Fernando. Por la tarde, o por la mañana si es un día con clase. Si tienes algo a esa hora, busca otra misa del mismo día. Se quita en Ajustes, Calendario oficial.
- **Hoy, sencillo**: solo lo siguiente, el plan y dónde apuntar. «Ver más» enseña el resto.

- **Tres facciones**: Físico, Personal y Profesional. En Hoy hay una tarjeta de cada una; al tocarla se abre lo suyo.
- **Añadir**: un botón y una ficha (evento, viaje, examen, aviso o libro). Ya no hay que escribir frases.
- **Viajes**: del día que sales al que vuelves, con hora si quieres. Esos días no hay clases, fijos ni gimnasio.
- **Quitar**: toca cualquier cosa en Hoy o en el Calendario. Lo que se repite puede quitarse solo ese día o siempre. Se puede deshacer.
- **Dónde**: escribes el sitio que quieras y los minutos de ida y vuelta. Los que ya has usado salen como sugerencia.
- **Hábitos**: salen en el plan el día que tocan, sin lista aparte. Se cambian en Ajustes → Hábitos.
- **Gimnasio**: solo tus rutinas y su día. Los ejercicios se ven al editar una rutina o al apuntar pesos.
- **Calendario**: el mes con tus objetivos y eventos. «Añadir» vale para un día, cada semana o cada día. Toca algo tuyo para cambiarlo o quitarlo.
- **Creatina**: la app elige la hora cada día (noche, en casa, a una hora del café) y la mueve si tienes algo.
- **Libro**: título, autor y páginas, lo que escribes tú. No se busca en ningún sitio.
- **Whoop**: se mira cada 15 minutos. Avisa si añade algo a la agenda y si una métrica entra o sale de su meta. VO₂ máx y masa magra se apuntan a mano.
- **Cuerpo**: lo de hoy va encendido y lo entrenado se apaga cada día. El contorno es tu recuperación y el corazón late a tu pulso en reposo.

## 7c. Atajos y Siri

Todo está en **Ajustes → Atajos y Siri**, con cada paso dibujado como en el editor de Atajos y una lista de **Comprobación** que se pone en verde cuando cada atajo llama a LifeOS.

- **Pausa y bloqueo** (automatización «Se abre»): te saca si toca bloquear; con la pausa consciente activada te enseña qué toca y te pregunta para qué entras.
- **Tiempo de uso** (automatización «Se cierra»): minutos por app.
- **Siri**: Justifica, Qué me toca, Hecho, Apunta, Empieza a estudiar, Para el enfoque, Voy por la página, Cómo estoy, Cuánto móvil llevo.
- Marca **Ejecutar inmediatamente** y desactiva **Notificar al ejecutar** en cada automatización.

## 8. Calendario de la universidad (opcional)

Si Comillas, Google Calendar o Apple Calendar te dan un enlace `.ics` o `webcal://`, pégalo en **Ajustes → Calendario** y pulsa **Importar**. Los eventos que digan «examen» o «parcial» se convierten en exámenes con plan de estudio automático. Si no, añádelos con el **+** o en el cierre del día: «examen macro 12 mayo a las 10:00».

---

## 9. Siri, CarPlay, Apple Watch y botón (10 min)

CarPlay no admite apps web, pero **Siri sí funciona dentro de CarPlay**. En **Ajustes → Siri, CarPlay y pantalla de inicio** tienes las URL y los pasos para crear tres atajos en la app Atajos:

- **«Oye Siri, qué me toca»**: te dice qué toca ahora y después, cómo vas, los críticos pendientes, si estás bloqueado y si tienes un examen en menos de 7 días.
- **«Oye Siri, hecho en LifeOS»**: marca el bloque en curso (o el último que acabó).
- **«Oye Siri, apunta en LifeOS»**: te pregunta «¿Qué apunto?» y dices «examen de conta el 15 de marzo a las 9».

Los mismos atajos funcionan en el Apple Watch. Para tenerlos como botón: mantén pulsado el fondo de la pantalla de inicio → **Editar → Añadir widget → Atajos**.

## Uso diario en 30 segundos

- **Hoy**: qué toca ahora, con cuenta atrás. Marca con el círculo o con *Hecho*.
- **+**: apunta exámenes, entregas, avances de proyecto («novela 800 palabras») u objetivos («objetivo: …»).
- **Salgo esta noche**: mañana se monta en modo post-fiesta.
- **Modos**: Normal, Vacaciones, Fin de semana, Post-fiesta, Viaje, Descanso. Toca uno para forzarlo ese día.
- **Cierre del día** (aviso cada noche): marca lo pendiente, haz las comprobaciones y apunta lo nuevo de la uni.
- **Domingo 21:00**: balance semanal. Si no lo haces, se bloquea el móvil.
- **Para ti**: recomendaciones que puedes aceptar con un toque (subir km, compensar gym, nueva aptitud del mes, nuevos objetivos).

## Para que otra persona tenga el suyo

Pásale tu enlace. Al abrirlo elige **Crear el mío desde cero**: cada persona recibe un ID propio y sus datos van separados. Para algo totalmente independiente, que repita esta guía con sus propias cuentas.

## Seguridad y copia

- Tu **ID** (Ajustes → Datos) es la llave de tus datos: no lo compartas.
- **Exportar** guarda una copia JSON completa. Hazlo de vez en cuando.
- Si el servidor falla, el bloqueo responde siempre «OK»: nunca te quedas sin móvil por un error.

## De LifeOS 27 a LifeOS 28 (y siguientes)

No hay que instalar nada nuevo. Es la misma app, con la misma dirección, el mismo icono y los mismos datos.
- **Cambiar de año:** en diciembre, ve a **Ajustes → Datos → Nueva edición**. LifeOS 27 se guarda con sus resultados en *Mi 2028 → Ediciones anteriores*. Mantienes historial, proyectos, ambiciones, hábitos, entreno y finanzas. Si quieres, repite tus objetivos a cero.
- **Mejoras y funciones nuevas:** se suben al mismo repositorio de GitHub. Vercel las publica solas y tus datos siguen en Supabase.

## Cambiar cosas más adelante

- **Horario del 2º cuatrimestre**: ya cargado. Para el siguiente, edita `public/presets.js` o pídemelo.
- **Clases particulares**: Ajustes → Horario → Añadir bloque.
- Para actualizar la app, sube los archivos nuevos al mismo repositorio de GitHub y Vercel la vuelve a publicar sola.
