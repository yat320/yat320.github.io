# Seguir sin Claude Code

Guía para seguir con estos juegos usando solo el chat de Claude (plan gratis o Pro, sin Code) y la página de GitHub.

## Cómo cambiar un juego de un solo archivo (la mayoría)

1. En GitHub, entrá a la carpeta del juego y abrí `index.html`. Tocá **Raw**, seleccioná todo y copialo. Si es muy largo para pegar, bajalo (botón de descarga) y adjuntalo al chat.
2. En un chat nuevo pegá esto:
   > Este es mi juego "NOMBRE", un solo archivo HTML. Quiero que [lo que quieras cambiar]. Devolveme el archivo entero ya cambiado, sin explicaciones largas.
3. Probalo: el chat te lo muestra, o guardalo como `index.html` y abrilo en el navegador.
4. Subilo: en GitHub, en el `index.html` del juego, tocá el lápiz (✏️), borrá todo, pegá el nuevo y tocá **Commit changes**. Si es grande, mejor **Add file → Upload files** dentro de la carpeta, con el archivo llamado `index.html`. En 1 o 2 minutos sale publicado en `https://yat320.github.io/CARPETA/`.

**Juego nuevo:** pedile al chat "un juego en un solo archivo HTML, que ande en el celular". Después, en GitHub, **Add file → Create new file**, escribí `nombre-del-juego/index.html` y pegalo. Por último, sumalo a la lista en `juegos/index.html`: pegale ese archivo al chat y pedile "agregá un link a nombre-del-juego/ con ícono, nombre y una línea".

## Qué se puede tocar desde el chat

- ✅ **Un archivo:** se cambia como dice arriba.
- ⚠️ **Varios archivos:** hay que pasarle al chat todos los archivos de la carpeta (menos imágenes y modelos) y subir solo los que cambió.
- ⛔ **Sale de otro repo:** no lo toques acá, porque se pisa cuando se actualice desde su repo. Para cambiarlo hace falta Code.

Los que dicen "artifact" son copias de un artifact de claude.ai. Podés cambiarlos acá directamente; el artifact original queda como estaba.

| Carpeta | Juego | Archivos | Se toca | Origen |
|---|---|---|---|---|
| arrancalo | Arrancalo | 1 | ✅ | hecho acá |
| athlon | Athlon | 3 | ⚠️ | hecho acá |
| barrio-del-taller | Barrio del Taller | 1 | ✅ | artifact |
| bosque-amanecer | El bosque que guardaba el amanecer | 1 | ✅ | artifact |
| bosque | El bosque que se apaga | 1 | ✅ | hecho acá |
| bricks-afloat | Bricks Afloat | 1 | ✅ | artifact |
| casa-de-gente | Casa de gente | 1 | ✅ | artifact |
| casa-que-se-suena | La casa que se sueña | 1 | ✅ | artifact |
| casa-sin-fin | La casa sin fin | 1 | ✅ | artifact |
| casa-viva | La casa viva | 1 | ✅ | hecho acá |
| choclos | Choclos en la Bristol | 1 | ✅ | artifact |
| criadero | Criadero de Personajes | 1 | ✅ | artifact |
| cruzada-de-ceniza | Cruzada de Ceniza | 1 | ✅ | artifact |
| cueva-cripto | Cueva Cripto | 1 | ✅ | artifact |
| dragonaria | Dragonaria · Islas elementales | 6 | ⚠️ | hecho acá |
| escalera-4d | Escalera al 4D | 1 | ✅ | artifact |
| frenesi | Frenesí Total | 1 | ✅ | artifact |
| garage-jam | Garage Jam | 1 | ✅ | artifact |
| garage-vr | Garage VR | 77 | ⛔ | código y modelos 3D (ver garage-vr/LEEME.md) |
| gaviota-ladrona | Gaviota Ladrona | 1 | ✅ | artifact |
| guardafaro | Guardafaro | 1 | ✅ | artifact |
| habitacion-a-oscuras | Habitación a oscuras | 1 | ✅ | artifact |
| habitacion | Habitación | 4 | ⚠️ | artifact |
| junk-car | Junk Car Teardown | 1 | ✅ | artifact |
| la-curva | La Curva | 1 | ✅ | artifact |
| las-acacias | Las Acacias Farm | 1 | ✅ | artifact |
| linaje | Linaje | 1 | ✅ | hecho acá |
| linea-de-frente | Línea de Frente | 1 | ✅ | artifact |
| lista-de-espera | Lista de espera | 5 | ⚠️ | hecho acá |
| mapa | Cómo funciona todo | 1 | ✅ | hecho acá |
| marea | Marea de Noche | 1 | ✅ | artifact |
| monstruos-de-ceniza | Monstruos de Ceniza | 1 | ✅ | artifact |
| monte-chico | Monte Chico | 1 | ✅ | artifact |
| mordisco | Mordisco | 1 | ✅ | hecho acá |
| mundo | Mundo: la vida desde la sopa | 3 | ⚠️ | hecho acá |
| palomas | ¡Fuera palomas! | 11 | ⚠️ | hecho acá |
| pericia | Pericia 3D | 1 | ⛔ | build de pericia-3d |
| planilandia | Planilandia Abierta | 1 | ✅ | artifact |
| punto | Punto | 1 | ✅ | artifact |
| quien-fue | ¿Quién fue? En la pradera | 1 | ✅ | artifact |
| recursivo | Recursivo | 6 | ⚠️ | artifact |
| reservas | Libro de reservas | 5 | ⚠️ | hecho acá |
| restaurante-ia | Tu restaurante en la IA | 4 | ⚠️ | hecho acá |
| scrapyard | Scrapyard Merge | 1 | ✅ | artifact |
| singularidad | Singularidad | 1 | ✅ | artifact |
| sobremesa | Sobremesa | 1 | ✅ | hecho acá |
| sospechoso | Sospechoso de Siempre | 1 | ⛔ | build de taller-mecanico |
| stay-in-the-light | Stay in the Light | 1 | ✅ | artifact |
| sueno-entero | El sueño entero | 1 | ✅ | artifact |
| sueno | El inconsciente | 1 | ✅ | hecho acá |
| tomates | Guerra de Tomates VR | 2 | ⚠️ | hecho acá |
| topo | Topo a bordo | 1 | ✅ | artifact |
| turno | Turno en orden | 2 | ⚠️ | hecho acá |
| ventana-roja | Ventana Roja | 1 | ✅ | hecho acá |
| waffles | Waffle Frenzy | 1 | ✅ | artifact |
| xr | Probá en el Quest | 2 | ⚠️ | hecho acá |

`juegos/index.html` es la página con la lista de todos (https://yat320.github.io/juegos/).

## Para cuando vuelvas a tener Code

- `CLAUDE.md` de este repo tiene las reglas para el agente.
- **Sospechoso de Siempre** vive en el repo `taller-mecanico`: ver `SEGUIR_SIN_CODE.md` de ese repo.
