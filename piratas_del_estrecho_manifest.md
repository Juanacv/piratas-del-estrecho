; ==============================================================================
; PIRATAS DEL ESTRECHO — MANIFIESTO TÉCNICO Y DE DISEÑO (ALFA DEFINITIVA)
; ==============================================================================
; Documento maestro íntegro y auto-contenido (sin secciones ni reglas omitidas):
; 1. Registro y Matchmaking 1v1: 1600 monedas iniciales si es la primera vez que
;    juega; persistencia de monedas y mazo acumulable de capitanes entre partidas.
; 2. Estructura de Fases:
;    - FASE 1 (Fase de Compra y Mazo): Única ventana donde se compran barcos
;      (obligatorio reunir al menos 3 barcos para los 3 huecos activos +
;      reservas opcionales) y nuevos capitanes (100 monedas, salen
;      aleatoriamente y se acumulan en el mazo del usuario), o se utilizan los
;      capitanes que el usuario ya tuviera acumulados en su mazo de partidas
;      anteriores. Durante la Fase de Juego nunca se compran barcos ni capitanes.
;    - FASE 2A (Pre-fase de Despliegue Inicial dentro de la Fase de Juego, 3 min
;      / 180 s): Al entrar al tablero de juego, los jugadores disponen de 3
;      minutos para pinchar en los 3 huecos activos de su panel, establecer los
;      3 primeros barcos (obligatorios) y colocar al lado de cada barco su
;      carta de capitán (opcional, de los comprados o acumulados en su mazo) y
;      desplegar los 3 barcos sobre las aguas someras de su base. Cuando acaban
;      los 3 minutos (o ambos confirman), ya no se pueden hacer cambios y
;      empieza la Ronda 1.
;    - FASE 2B (Combate y Exploración, Rondas 1 a 15): Se juega con los 3 barcos
;      fijados. SOLO se puede volver a elegir un barco o un capitán en el hueco
;      si se hunde uno de tus barcos activos y escoges un reemplazo de tu
;      Reserva pre-comprada (y otro capitán libre de tu mazo que no se haya
;      hundido en esta partida) para desplegarlo en las aguas someras de tu base.
; 3. Catálogo y Precios: 250 (Balandro), 350 (Goleta), 500 (Bergantín),
;    800 (Fragata) y 1100 (Galeón). Presupuesto sin techo artificial.
; 4. Comportamiento de los Capitanes (7 reglas):
;    - Valen 100 monedas (al comprarlos en la Fase de Compra).
;    - Salen aleatoriamente al comprarlos.
;    - Son opcionales (ningún barco está obligado a llevar capitán).
;    - Se pueden acumular en el mazo persistente del usuario entre partidas
;      (sin límite de cantidad y pudiendo tener varios del mismo tipo).
;    - Modifican los atributos del barco que tengan al lado (la carta de barco
;      emparejada en su mismo renglón/par del panel).
;    - Se hunden con su barco si este cae a 0 PV (no pueden volver a usarse en
;      el resto de esa partida).
;    - Se recuperan íntegramente en el mazo del usuario para la próxima partida.
; 5. Turnos barco a barco (1.0.23): cada turno es la activación de un solo barco
;    (20 s) y los jugadores se alternan (J1, J2, J1, J2...); el Jugador 1 abre las
;    rondas impares y el Jugador 2 las pares.
; 5b. Viento: aleatorio (random) en la Ronda 1 y cambia aleatoriamente cada 4
;    rondas (rondas 1, 5, 9 y 13); Popa y Aleta dan +1 PA, Través 0 PA,
;    Proa -1 PA, con suelo mínimo de 3 PA por barco.
; 6. Movimiento: grafo Dijkstra (256 x 6 x 3) con 1 giro de 60° gratis tras
;    avanzar 2 hexágonos rectos (HEX_POR_GIRO_LIBRE = 2) y ruta estilo Civ V.
; 7. Combate de Cañón y Doble Andanada: abanicos laterales a babor/estribor,
;    caída por distancia 100% (R1) / 66% (R2) / 33% (R3), enfilada x1.5 por
;    proa/popa, defensa del barco (5/10/15/20/25%) exclusiva frente a cañonazos.
;    El primer disparo de la activación (babor o estribor) cuesta 2 PA; el
;    segundo disparo en la misma activación por el costado opuesto (Doble
;    Andanada) cuesta 1 PA adicional, sumando un total de 3 PA (2 PA + 1 PA),
;    y es exclusivo de Fragata y Galeón.
; 8. Hundimiento: si un barco llega a 0 PV (por cañones, base o abordaje), se
;    hunde junto con su capitán (para el resto de esa partida); sus 2 lingotes
;    de mayor valor quedan en un barril en el hexágono del hundimiento y el resto
;    de su carga se pierde, habilitando su hueco para elegir un barco y capitán
;    disponibles en la Reserva/Mazo.
; 9. Abordaje y Barriles: ambos barcos reciben el 50% del valor de ataque del
;    otro (sin defensa de cañones) + saqueo/intercambio de hasta 2 lingotes y
;    generación de barril en hexágono aleatorio de mar profundo (nunca en aguas
;    someras, ni en tierra, ni en la zona de exclusión de 2 hex de las bases).
; 10. Exploración y Reparación: ambas exigen estar en aguas someras (+15 PV en
;     isla neutral, +30 PV en base propia); cofre pirata con tapa que vuela por
;     los aires y popup tipo bocadillo con matriz 4x3 (central, 12 lingotes) o
;     4x2 (normal, 8 lingotes).
; 11. Modelos 3D de barcos (GLB, estilo ficha de mesa): especificación y cambios
;    requeridos tras la revisión del paquete piratas_modelos_fichas.zip (escala
;    respecto al hexágono, color de equipo, troneras, nodos con nombre y efectos
;    de daño separados). Ver la sección [Models3D].
; ==============================================================================

[Meta]
name=Piratas del Estrecho
version=1.0.23-alpha-final
status=alfa-definitiva
genre=Táctico naval hexagonal por turnos (1v1 competitivo online)
pre_game_deployment_duration_minutes=3
target_match_duration_minutes=30
max_rounds=15
turn_timer_seconds=20 (por activación de un barco)
players=2

[Architecture]
monorepo_packages=shared-engine, client-web, server-game
engine_language=TypeScript 5.x (lógica pura determinista e isomórfica sin dependencias DOM)
frontend_framework=Vue 3 (Composition API) + Pinia + Vite
renderer_3d=Three.js (WebGL2) + GSAP 3 (interpolaciones y cinemáticas)
backend_framework=NestJS + Socket.io (WebSockets con validación autoritativa en servidor)
database_state=Redis (partidas activas en memoria y colas de matchmaking) + PostgreSQL (cuentas de usuario, monedero persistente, mazo acumulable de capitanes e historial)

[Matchmaking]
auth_required=true (registro e inicio de sesión de usuario con perfil persistente en base de datos)
first_time_wallet_grant=1600 monedas otorgadas automáticamente al registrarse y jugar por primera vez
pairing_mode=Cola 1v1 en tiempo real; el servidor empareja a 2 jugadores registrados y crea una sala de partida
purchase_phase_exclusivity=SOLO se compran barcos y nuevos capitanes en la Fase de Compra previa. Es OBLIGATORIO reunir al menos 3 barcos para poder iniciar la partida (para cubrir los 3 huecos de juego iniciales), más barcos de reserva opcionales si el presupuesto lo permite. Los capitanes son opcionales, valen 100 monedas, salen aleatoriamente y se pueden acumular en el mazo del usuario de una partida para otra. En la Fase de Juego ya se juega exclusivamente con lo adquirido/acumulado en la fase anterior.
pre_game_deployment_subphase=Al comenzar la Fase de Juego, existe una Pre-fase de Despliegue Inicial de 3 minutos (180 s). Durante estos 3 minutos, cada jugador pincha en cada uno de los 3 huecos de flota para establecer los 3 primeros barcos que van a jugarse, colocar al lado de cada barco un capitán opcional de su mazo (que modifica los atributos del barco que tiene al lado) y situar los 3 barcos sobre los hexágonos de aguas someras de su base. Cuando acaban los 3 minutos (o ambos jugadores confirman), ya no se pueden hacer cambios y arranca la Ronda 1.
reserve_replacement_only_on_sink=Durante las rondas de juego (Rondas 1 a 15), la alineación activa es inamovible: SOLO se puede volver a elegir un barco o un capitán en un hueco si se hunde el barco activo de ese hueco (0 PV) y el jugador escoge un barco de reemplazo de su Reserva pre-comprada (y opcionalmente otro capitán acumulado en su mazo que no se haya hundido en esta partida).

[Economy]
starting_coins_first_time=1600
max_ships_per_match=6 (3 activos + hasta 3 de reserva; límite de compra en la Fase de Compra)
max_reserve_ships=3
max_fleet_budget=unlimited (sin límite artificial de 2500 monedas; quien acumule oro puede armar una flota de Galeones)
min_ships_required_to_play=3 (es obligatorio comprar/tener al menos 3 barcos en la Fase de Compra para ocupar los 3 huecos activos iniciales; no es obligatorio comprar los 6 barcos ni reservas ni capitanes)
max_active_ships_on_board=3
reserve_ships_allowed=true (hasta 3, opcionales; comprados únicamente en la Fase de Compra previa y elegibles solo cuando se hunde uno de los 3 barcos activos en el mar)
captain_cost=100 (opcional; cada nuevo capitán cuesta 100 monedas en la Fase de Compra, sale aleatoriamente y se acumula en el mazo persistente del usuario)
captain_deck_accumulation=Los capitanes se pueden acumular sin límite en el mazo del usuario a lo largo de las partidas (incluyendo múltiples copias del mismo rasgo). Si un barco con capitán se hunde durante una partida, ese capitán se hunde con su barco y no puede volver a usarse en esa misma partida; pero al terminar la partida el mazo del usuario recupera todos sus capitanes para la próxima partida.
purchase_restriction=Queda prohibido comprar barcos o capitanes una vez iniciada la Fase de Juego. El oro descargado en la base durante la partida suma para la puntuación final y el monedero persistente.
match_payout=Al terminar la partida cada jugador cobra en su monedero el 100 % del oro que haya descargado en su base, y el ganador de la partida (el de mayor puntuación por valor de lingotes, ver [Scoring]) recibe además 600 monedas (win_bonus; si empatan, ninguno lo recibe). El 50 % de las bodegas cuenta para la puntuación y por tanto para decidir el ganador, pero no se cobra. El oro del monedero se gasta en barcos y capitanes en la Fase de Compra.

[GameLoop]
phases=1. Fase de Compra y Mazo (en lobby tras emparejar: compra obligatoria de al menos 3 barcos + reservas opcionales + capitanes nuevos aleatorios a 100 monedas que se acumulan en el mazo del usuario) -> 2A. Fase de Juego - Pre-fase de Despliegue Inicial (3 minutos / 180 s para elegir los 3 primeros barcos, ponerles al lado sus capitanes opcionales del mazo y colocarlos en las aguas someras de la base; al expirar los 3 min se bloquean los cambios) -> 2B. Fase de Juego - Rondas Navales (15 rondas con viento inicial aleatorio) -> 3. Recuento Final y recuperación íntegra del mazo de capitanes
pre_game_setup_duration_sec=180
rounds_max=15
turn_structure=Turnos barco a barco: cada turno es la activación de un solo barco y los jugadores se alternan (Jugador 1, Jugador 2, Jugador 1, Jugador 2...) hasta que ambos han activado sus 3 barcos o han pasado. El jugador que abre la ronda se alterna: el Jugador 1 abre las rondas impares y el Jugador 2 las pares (Ronda 1: J1, J2, J1, J2, J1, J2; Ronda 2: J2, J1, J2, J1, J2, J1). Si un jugador ya no tiene barcos por activar (o pasa el resto de la ronda), el otro activa seguidos los que le queden. Un barco que no se activa en la ronda cuenta como pasado (y recibe los cañones de base si está en la zona roja). Motivo (simulaciones de bots, 1.0.23, unas 1500 partidas espejo por variante): alternando turnos de jugador completo con el Jugador 1 abriendo siempre, el Jugador 1 ganaba el 71 %; alternando quién abre cada ronda, el 46 %; barco a barco con el Jugador 1 abriendo siempre, el 68 %; barco a barco alternando quién abre cada ronda, el 49-51 %.
turn_duration_sec=20 por activación (15 rondas x 6 activaciones x 20 s = 30 minutos de tope máximo para las 15 rondas)
annihilation_grace_rounds=2
annihilation_rule=Si un jugador se queda con 0 barcos en el mar y 0 barcos en su reserva (aniquilación total), el rival dispone de un máximo de 2 rondas adicionales de gracia (o hasta llegar a la Ronda 15, lo que ocurra antes) jugando en solitario para recoger y descargar tesoros antes de que la partida concluya.

[Scoring]
base_unloaded_ingots_multiplier=1.0 (100% del valor de los lingotes descargados en la propia base)
surviving_ships_cargo_multiplier=0.5 (50% del valor de los lingotes que sigan en la bodega de barcos vivos no hundidos al terminar la Ronda 15)
sunk_ship_cargo_loss=Si un barco se hunde (0 PV), sus 2 lingotes de mayor valor quedan en un barril en el mismo hexágono del hundimiento (sin intercambio: el que lo hunde tiene que maniobrar para recogerlo y el rival puede disputarlo) y el resto de su carga se pierde definitivamente en el fondo del mar.
sunk_enemy_ships_bonus=0 (hundir barcos enemigos NO otorga puntos ni monedas mágicas; el combate sirve para robar carga mediante abordaje o negar tesoros al rival, nunca es más rentable que explorar y asegurar lingotes)
tie_breaker=1. Mayor oro descargado en base -> 2. Mayor valor de flota viva en el mar -> 3. Victoria compartida

[Board]
orientation=pointy-top
offset_layout=odd-r (filas impares desplazadas +0.5 hexágonos a la derecha)
cols=16
rows=16
total_hexes=256
hex_radius_world=1.15
cube_constraint=x + y + z = 0

[Geometry]
; Vectores de dirección cúbica (d0..d5):
dir.0=+1, -1,  0 ; E  (0 deg)
dir.1= 0, -1, +1 ; SE (60 deg)
dir.2=-1,  0, +1 ; SO (120 deg)
dir.3=-1, +1,  0 ; O  (180 deg)
dir.4= 0, +1, -1 ; NO (240 deg)
dir.5=+1,  0, -1 ; NE (300 deg)

; Conversiones exactas odd-r <-> cúbicas:
offset_to_cube_x=col - ((row - (row & 1)) >> 1)
offset_to_cube_z=row
offset_to_cube_y=-x - z
cube_to_offset_row=z
cube_to_offset_col=x + ((z - (z & 1)) >> 1)
cube_distance=max(abs(ax - bx), abs(ay - by), abs(az - bz))

; Abanico lateral de disparo (Babor / Estribor) y Puntos Ciegos (Maniobra en T):
starboard_vectors=D1 = dir[(bowDir + 1) % 6], D2 = dir[(bowDir + 2) % 6]
port_vectors=D1 = dir[(bowDir + 4) % 6], D2 = dir[(bowDir + 5) % 6]
broadside_arc_formula=Para dist en 1..R y para a en 0..dist (con b = dist - a): targetCube = originCube + a*D1 + b*D2 (genera 2 hexágonos a dist 1, 3 a dist 2 y 4 a dist 3)
blind_spot_corridors=Los vectores longitudinales Proa (+0: origin + n*dir[bowDir]) y Popa (+3: origin + n*dir[(bowDir+3)%6]) quedan 100% fuera de los abanicos laterales en todas las distancias (n=1, 2, 3), permitiendo aproximación y cruce en "T" por barcos pequeños.

[Terrain.Islands]
total_islands=7
central_island_count=1
central_island_land_hexes=3
central_island_ingots=12
refill_round=8 (al inicio de la Ronda 8 se regeneran los tesoros de la mitad de las islas: 3 de las 7, la central incluida como posible, elegidas al azar entre las combinaciones cuya distancia media a las dos bases difiere como mucho 0,5 hex. Esas 3 islas vuelven a estar sin explorar, lo que quedara en sus cofres se pierde y el cofre se sortea de nuevo al explorarlas; las otras 4 conservan lo que les quedara. Las islas regeneradas se muestran a los dos jugadores. Las islas no cambian de sitio. Motivo: sin reabastecimiento el último cofre se abría hacia la Ronda 7 y las Rondas 10 a 15 apenas aportaban; regenerar todas duplicaba el oro, y elegir la mitad sin igualar distancias daba ventaja al jugador más cercano en 3 de cada 4 partidas)
placement=La isla central está siempre en el centro del tablero; las 6 normales se colocan al azar en cada partida (nunca en el borde, con canales de mar profundo entre islas, sus aguas someras fuera de la zona roja de las bases y a la misma distancia media de las dos bases)
normal_islands_count=6
normal_island_land_hexes=2..3
normal_island_ingots=8 (6 hasta la 1.0.18; total del mapa 12 + 6 x 8 = 60 lingotes)

[Terrain.Shallow]
adjacency_rule=Todo hexágono de aguas someras (shallow) DEBE ser estrictamente adyacente (cube_distance == 1) a al menos un hexágono de tierra (land) de su isla o a la roca de una base (base_p1 / base_p2). Prohibidas las aguas someras huérfanas en mar abierto.
visual_material=Turquesa mate/satinado uniforme (roughness >= 0.45, metalness <= 0.05) sin brillos especulares blancos.
entry_pa_cost=2
allows_exploration=true (si es adyacente a una isla neutral no explorada)
allows_repair=true (+15 PV en aguas someras de isla neutral, +30 PV en aguas someras de la propia base)

[Terrain.Deep]
entry_pa_cost=1
allows_exploration=false
repair_allowed=false (prohibido reparar en mar profundo)

[Bases]
placement_rule=Al inicio de cada partida se eligen al azar 2 de las 4 esquinas del tablero (NO, NE, SO, SE) para ubicar las bases de Jugador 1 y Jugador 2.
surrounding_ring=6 hexágonos de aguas someras propias alrededor del peñón de la base (cube_distance == 1)
pre_game_base_placement=Durante la Pre-fase de Despliegue Inicial de 3 minutos (180 s), cada jugador pincha en los 3 huecos de su panel, asigna los 3 primeros barcos, coloca a su lado las cartas opcionales de capitán y sitúa los barcos sobre los hexágonos de aguas someras de su base. Al terminar los 3 minutos, quedan fijados y empieza la partida.
cargo_unload_rule=Al entrar o estar en un hexágono de aguas someras de tu propia base, los lingotes de la bodega se descargan automáticamente (0 PA) sumando el 100% de su valor a tu tesoro seguro.
reserve_deploy_on_sink=Durante las rondas de juego (Rondas 1..15), SOLO si uno de tus 3 barcos activos se hunde (0 PV), puedes pinchar en su hueco vacío al empezar uno de tus turnos (antes de activar un barco) para elegir un barco de tu Reserva (y opcionalmente un capitán disponible en tu mazo que no se haya hundido en esta partida) y desplegarlo en un hexágono libre de aguas someras de tu base.

[BaseCannons]
danger_radius_hexes=2
trigger_timing=Se dispara automáticamente al finalizar la activación (turno individual) de cualquier barco enemigo que termine su activación dentro del radio de 2 hexágonos (cube_distance <= 2) de la base rival.
damage_formula=ceil(0.50 * pvMaximosDelBarcoObjetivo) ; Quita siempre el 50% de los PV máximos del barco
damaged_ship_behavior=1) Si el barco entra al 100% de vida (ej. Galeón 120/120 PV), pierde 60 PV y queda exactamente al 50% (60/120 PV, estado de advertencia con velas rotas y fuego en cubierta). 2) Si el barco ya venía dañado con <= 50% de sus PV máximos o recibe un segundo impacto en un turno posterior, pierde otro 50% de sus PV máximos, cae a 0 PV, se hunde inmediatamente junto con su capitán y pierde toda su carga. 3) Si el barco entra ya dañado pero con > 50% de vida (ej. 95/120 PV), se le resta igualmente el 50% de sus PV máximos (95 - 60 = 35/120 PV), quedando en estado crítico (< 50% PV) sin hundirse hasta el siguiente impacto.
ui_warning_text=Zona roja (2 hex): cañones de base (-50% PV máx.)

[Wind]
directions=6 (0:E, 1:SE, 2:SO, 3:O, 4:NO, 5:NE)
initial_round_1_rule=En la Ronda 1 la dirección del viento (0..5) se escoge de forma totalmente aleatoria (random) por el servidor.
change_interval_rounds=4 (cambia aleatoriamente al inicio de las rondas 1, 5, 9 y 13)
angle_diff_0_popa=+1 PA (diferencia de 0 pasos respecto al rumbo inicial del barco)
angle_diff_1_aleta=+1 PA (diferencia de 1 paso / 60° a babor o estribor respecto al viento)
angle_diff_2_traves=0 PA (diferencia de 2 pasos / 120°)
angle_diff_3_proa=-1 PA (diferencia de 3 pasos / 180°, viento en contra)
min_pa_floor=3
formula_pa_activacion=max(3, paBaseDelBarco + modificadorViento)

[Ships.Catalog]
; Precios oficiales: 250, 350, 500, 800 y 1100 monedas (1.0.20; antes 200, 350, 550, 800 y 1100).
; PA base oficiales: Balandro 8, Goleta 7, Bergantín 6, Fragata 5, Galeón 5 (con viento en popa/aleta +1; en proa -1, con suelo mínimo de 3 PA).
; Doble andanada (2 PA el primer costado + 1 PA el segundo costado = 3 PA totales) exclusiva de Fragata y Galeón.
ship_occupancy=cada barco ocupa exactamente 1 hexágono (lógico, validado por el servidor) y nunca puede haber dos barcos en el mismo hexágono; el modelo 3D debe caber visualmente dentro de su hexágono (ver [Models3D])
ship.sloop=id:sloop, name:Balandro, cost:250, hp:50, pa_base:8, base_fire_dmg:15, range:1, defense_pct:5, boarding_dmg:8, cargo:5, double_broadside:false, masts:1
ship.schooner=id:schooner, name:Goleta, cost:350, hp:60, pa_base:7, base_fire_dmg:22, range:2, defense_pct:10, boarding_dmg:11, cargo:5, double_broadside:false, masts:2
ship.brigantine=id:brigantine, name:Bergantín, cost:500, hp:80, pa_base:6, base_fire_dmg:30, range:2, defense_pct:15, boarding_dmg:15, cargo:6, double_broadside:false, masts:2
ship.frigate=id:frigate, name:Fragata, cost:800, hp:100, pa_base:5, base_fire_dmg:40, range:3, defense_pct:20, boarding_dmg:20, cargo:8, double_broadside:true, masts:3
ship.galleon=id:galleon, name:Galeón, cost:1100, hp:120, pa_base:5, base_fire_dmg:50, range:3, defense_pct:25, boarding_dmg:25, cargo:10, double_broadside:true, masts:3

[Captains]
; Las 7 reglas de comportamiento de los capitanes:
; 1. Valen 100 monedas.
; 2. Salen aleatoriamente al comprarlos.
; 3. Son opcionales.
; 4. Se pueden acumular en el mazo del usuario entre partidas.
; 5. Modifican los atributos del barco que tengan al lado (en su mismo par/renglón del panel).
; 6. Se hunden con su barco durante la partida actual.
; 7. Se recuperan para la próxima partida en el mazo del usuario.
cost=100
mandatory=false (son opcionales; no es obligatorio comprar ni asignar capitanes para jugar)
acquisition_mode=random_draw (al pagar 100 monedas en la Fase de Compra, sale aleatoriamente un capitán del catálogo)
can_accumulate_in_deck=true (se pueden acumular sin límite en el mazo persistente del usuario a través de las partidas, pudiendo guardar y usar varios capitanes —incluso repetidos— en diferentes barcos)
adjacent_ship_modifier_rule=Cada carta de capitán colocada en el hueco derecho de un par (.pair) modifica única y exclusivamente los atributos del barco que tiene justo a su lado izquierdo. Si el barco se hunde, ese modificador desaparece con él.
sink_with_ship_rule=Los capitanes se hunden con su barco: si el barco que tiene al lado es hundido (0 PV) durante la partida, ese capitán muere/naufraga para el resto de esa partida y no puede reasignarse a ningún barco de reserva durante esa misma partida.
deck_recovery_next_match=Al finalizar la partida, el mazo del usuario recupera automáticamente todos sus capitanes (incluidos los que se hundieron con su barco) para poder volver a usarlos en próximas partidas sin pagar de nuevo.
max_per_ship=1 (1 hueco de capitán al lado de cada hueco de barco)
trait.lobo_de_mar=name:Lobo de Mar, target_stat:pa_base, modifier:+1 PA base al barco que tenga al lado
trait.maestro_artillero=name:Maestro Artillero, target_stat:base_fire_dmg, modifier:+15% al valor de ataque base del barco que tenga al lado (redondeado al entero más cercano)
trait.casco_reforzado=name:Casco Reforzado, target_stat:hp, modifier:+20% a los PV máximos del barco que tenga al lado
trait.blindaje_roble=name:Blindaje de Roble, target_stat:defense_pct, modifier:+5% adicional al porcentaje de defensa frente a cañonazos del barco que tenga al lado
trait.contrabandista=name:Contrabandista, target_stat:cargo, modifier:+1 espacio adicional de bodega de lingotes al barco que tenga al lado

[Movement]
graph_state_space=(col: 0..15, row: 0..15, dir: 0..5, rectoAcum: 0..2) ; 4608 estados posibles
hex_por_giro_libre=2
advance_deep_cost=1 PA (incrementa rectoAcum = min(2, rectoAcum + 1))
advance_shallow_cost=2 PA (incrementa rectoAcum = min(2, rectoAcum + 1))
turn_60_free_condition=Si rectoAcum >= 2, girar 60° (babor o estribor) cuesta 0 PA y reinicia rectoAcum = 0
turn_60_paid_condition=Si rectoAcum < 2, girar 60° cuesta 1 PA y reinicia rectoAcum = 0
forbidden_tiles=land, base_p1, base_p2 y cualquier hexágono ocupado actualmente por otro barco vivo

[Movement.UI]
style=Civilization V
hover_behavior=Al pasar el ratón por cualquier hexágono del mapa (incluso a 10 casillas de distancia), se traza la ruta completa hasta el cursor pero se trunca (clamp) en el último hexágono alcanzable con los PA disponibles del barco en este turno.
cost_badge=Círculo azul con el coste en PA exactos encima del hexágono donde se detendrá el barco este turno.

[Combat.Fire]
first_shot_ap_cost=2 (el primer disparo de la activación, ya sea por babor o por estribor, cuesta 2 PA)
second_shot_double_broadside_ap_cost=1 (si el barco es Fragata o Galeón y dispara por el otro costado en la misma activación, el segundo disparo cuesta 1 PA adicional)
double_broadside_total_ap_cost=3 (2 PA del primer costado + 1 PA del segundo costado = 3 PA en total por usar la Doble Andanada)
limit_standard=Balandro, Goleta y Bergantín (double_broadside=false): máximo 1 disparo por activación (babor O estribor, coste 2 PA).
limit_heavy=Fragata y Galeón (double_broadside=true): pueden disparar hasta 2 veces por activación si tienen PA suficientes, máximo 1 vez por babor y 1 vez por estribor (Doble Andanada: 2 PA el primer lado + 1 PA el segundo lado = 3 PA en total).
distance_falloff=Rango 1: 100% (1.00) | Rango 2: 66% (0.66) | Rango 3: 33% (0.33)
raking_fire_enfilada=Si el disparo impacta al barco objetivo desde su corredor longitudinal de Proa o Popa, aplica multiplicador de enfilada x1.5 (+50% de daño).
defense_application=La defensa del barco (defense_pct: 5%, 10%, 15%, 20%, 25% + rasgo del capitán que tenga al lado si aplica) reduce únicamente el daño de los cañonazos.
damage_formula=round(ataqueEfectivoBarco * factorDistancia * factorEnfilada * (1 - defense_pct_objetivo / 100))
visual_50pct_threshold=Al caer a <= 50% de PV máximos, el modelo 3D cambia a velas rasgadas + humo negro y fuego en cubierta.
visual_0pct_sink=Al caer a 0 PV, animación de escora y hundimiento bajo el mar; el capitán que tenía al lado se hunde con su barco (para esta partida) sus 2 lingotes de mayor valor quedan flotando en un barril en ese mismo hexágono y el resto de su carga se pierde en el fondo del mar.

[Combat.Boarding]
range_hexes=1 (hexágono adyacente, cube_distance == 1, incluyendo los puntos ciegos de proa y popa en maniobra en T)
ap_cost=Consume todos los PA restantes del barco atacante (requiere tener al menos 2 PA disponibles)
limit_per_activation=1 abordaje por barco y activación
boarding_mutual_damage_rule=En el abordaje no se aplica la defensa contra cañones. Ambos barcos combaten cuerpo a cuerpo y se infligen simultáneamente el 50% de su valor de ataque base (round(0.5 * base_fire_dmg): Balandro 8 PV, Goleta 11 PV, Bergantín 15 PV, Fragata 20 PV, Galeón 25 PV). Si un barco cae a 0 PV durante el abordaje, se hunde junto con su capitán y pierde su carga restante.
loot_max_ingots=2
loot_priority_order=Platino (150) > Oro (100) > Plata (50)
loot_exchange_algorithm=Si el atacante sobrevive al choque de abordaje, se seleccionan hasta 2 lingotes de MAYOR valor del barco atacado (1 si solo tiene 1) y se procesan uno por uno: (A) Si el barco atacante tiene hueco libre en su bodega, el lingote entra directamente a la bodega (con 2 o más huecos libres entran los 2 y NO se genera barril; con 1 solo hueco libre el primero llena el hueco y el segundo pasa a la regla de bodega llena generando un barril de 1 lingote). (B) Si la bodega del atacante está llena y el lingote del atacado tiene un valor MAYOR O IGUAL (>=) que el lingote de MENOR valor del atacante, se intercambian: el atacante guarda el de mayor valor y su lingote de menor valor desplazado cae al mar dentro del barril. (C) Si la bodega del atacante está llena y el lingote del atacado es de MENOR valor (<) que todos los lingotes del atacante, el atacante se queda exactamente igual y ese lingote del atacado cae directamente al mar dentro del barril.

[Barrels]
count_initial=0 (al inicio de la partida NO hay barriles en el mapa)
sink_barrel=Al hundirse un barco (por cañones, abordaje o cañones de base) sus 2 lingotes de mayor valor quedan en un barril en el hexágono del hundimiento, aunque sea de aguas someras o esté cerca de una base (si ya hubiera un barril en ese hexágono, va al hexágono válido más cercano). Si un abordaje hunde al barco atacado no hay saqueo: su carga sigue esta regla.
max_ingots_per_barrel=2 (contiene 1 o 2 lingotes según cuántos hayan sobrado en el abordaje)
spawn_rule=Cuando un abordaje arroja 1 o 2 lingotes al mar, el barril aparece en un hexágono aleatorio de mar profundo (deep) que esté libre de barcos y de otros barriles. NUNCA puede aparecer en aguas someras (shallow), ni en tierra (land), ni dentro de la zona de exclusión de 2 hexágonos de ninguna de las dos bases (exige cube_distance > 2 respecto a base_p1 y base_p2).
pickup_range=1 (se recoge automáticamente pasando por encima [distancia 0] o pasando por un hexágono adyacente [distancia 1])
pickup_ap_cost=0
pickup_condition=El barco que pasa al lado o por encima carga automáticamente en su bodega los lingotes del barril mientras tenga huecos libres.

[Repair]
terrain_requirement=Exclusivamente en hexágonos de aguas someras (shallow). Prohibido reparar en mar profundo (deep).
ap_cost=Consume la activación completa del barco (requiere que el barco no haya disparado, abordado ni explorado en ese turno)
heal_island_shallow=+15 PV (sin superar nunca los PV máximos del barco)
heal_base_shallow=+30 PV (en las aguas someras de tu propia base, sin superar los PV máximos)

[Exploration]
terrain_requirement=El barco debe encontrarse en un hexágono de aguas someras (shallow) adyacente a una isla neutral no explorada.
ap_cost=2
ingots_values=Platino: 150 monedas | Oro: 100 monedas | Plata: 50 monedas
pickup_cost=0 PA por cada lingote pulsado en la matriz del popup mientras el barco siga en aguas someras de esa isla y tenga hueco en bodega.

[Exploration.Visuals]
step_1_palm_sink=Al pulsar "Explorar Isla (2 PA)", la palmera de la isla tiembla y se hunde bajo la arena.
step_2_chest_emerge=Emerge un cofre del tesoro pirata de madera con herrajes metálicos, asas laterales y cerradura frontal.
step_3_lid_fly_away=La tapa abovedada del cofre sale volando por los aires dando vueltas y cae al mar con un chapoteo; el cofre queda destapado en la isla con un único lingote genérico dentro que asoma muy poco.
step_4_popup_matrix=Se despliega encima del cofre un popup en bocadillo tipo cómic con una matriz de 4x3 (12 lingotes en la Isla Central) o 4x2 (8 lingotes en las Islas Normales) para elegir qué lingotes cargar.
popup_close_conditions=El popup se cierra automáticamente si: 1) el barco se mueve fuera de las aguas someras de esa isla, 2) el jugador vuelve a pinchar sobre el cofre 3D, 3) se recogen todos los lingotes, o 4) el jugador pulsa cualquier botón de acción del HUD.

[Models3D]
; Especificación de los modelos 3D de barcos (estilo ficha de juego de mesa), basada en la revisión del paquete piratas_modelos_fichas.zip.
format=GLB (glTF 2.0 binario), 1 archivo por barco y estado: 5 barcos x 2 estados (intacto y dañado) = 10 archivos
files.intact=sloop_balandro.glb, schooner_goleta.glb, brigantine_bergantin.glb, frigate_fragata.glb, galleon_galeon.glb
files.damaged=sloop_balandro_damaged.glb, schooner_goleta_damaged.glb, brigantine_bergantin_damaged.glb, frigate_fragata_damaged.glb, galleon_galeon_damaged.glb
source_backup=.obj + .mtl por modelo para edición en Blender u otros DCC
shading=colores por vértice (COLOR_0), PBR metallic 0 y roughness 0.85, normales planas por cara, sin texturas
orientation=proa hacia +X, +Y arriba, plano de flotación en y = 0; el origen del nodo raíz es el centro del casco a nivel de flotación
bow_rotation=rotation.y = -bowDir * PI / 3 (bowDir 0 = Este, 1 = Sureste)
hex_size_world=hex_radius_world 1.15 (ver [Board]): los barcos apuntan siempre hacia el centro de un hexágono vecino, así que a lo largo de la proa el hexágono mide solo 1.99 de cara a cara (semiancho 0.996) y no los 2.30 de punta a punta
scale_rule=la escala del barco es relativa al Galeón. Toda la geometría (incluidos bauprés, botavaras, castillo de popa y velas) debe quedar dentro del hexágono: alcance máximo desde el origen del modelo, tanto por proa como por popa, = 0.90 x 0.996 x escala. El origen se coloca en el centro de la geometría a lo largo de X, de modo que proa y popa lleguen igual
scale.sloop=0.60 -> alcance 0.54 por proa y por popa (eslora total 1.08)
scale.schooner=0.72 -> alcance 0.65 (eslora total 1.29)
scale.brigantine=0.80 -> alcance 0.72 (eslora total 1.43)
scale.frigate=0.90 -> alcance 0.81 (eslora total 1.61)
scale.galleon=1.00 -> alcance 0.90 (eslora total 1.79)
current_files_total_length=2.69 (Balandro), 3.79 (Goleta), 4.04 (Bergantín), 3.85 (Fragata), 4.16 (Galeón); no son proporcionales a la escala del catálogo, no están centrados en el origen (el bauprés los desplaza hasta +0.33, por ejemplo el Galeón va de -1.75 a +2.41) y no caben en el hexágono
import_factor_provisional=recentrar en X y aplicar Balandro 0.40, Goleta 0.34, Bergantín 0.36, Fragata 0.42 y Galeón 0.43 (solo hasta re-exportar los modelos con la eslora definitiva)
hull_beam_check=la manga del casco ya es proporcional a la escala del catálogo (0.64, 0.69, 0.77, 0.86 y 1.00 frente a 0.60, 0.72, 0.80, 0.90 y 1.00) y se mantiene
triangle_budget=máximo 1500 triángulos y 200 KB por modelo; estado actual: 409 a 889 triángulos (intactos) y 853 a 1303 (dañados), de 50 a 157 KB
draw_calls=1 por barco más los efectos de fuego y humo
damage_swap=al caer a <= 50% de los PV máximos el barco cambia al modelo _damaged (velas rasgadas y ennegrecidas, casco chamuscado, humo negro y fuego en cubierta)
; Cambios requeridos sobre el paquete actual:
change.1_scale=recentrar y reescalar cada barco según scale_rule (hoy ningún modelo cabe en su hexágono: el Galeón mide 4.16 de eslora frente a 1.99 disponibles)
change.2_booms=acortar las botavaras de popa de la Goleta y el Bergantín: pueden sobresalir como máximo el 10% de la eslora del casco por la popa
change.3_galleon_castle=cerrar el castillo de popa del Galeón (caras exteriores y tapa, normales hacia fuera, sin interior rojo) y limitar su manga a la del casco (hoy llega a 2.31 frente a 1.64 del casco)
change.4_team_color=separar un material y nodo team (banderín del palo mayor, ribete de las velas y franja del casco) en blanco neutro tintable por jugador: azul #2f7bd9 (jugador 1) y rojo #d93a30 (jugador 2); el resto del modelo sin azules ni rojos puros
change.5_gunports=troneras visibles en ambos costados, solo decorativas (no afectan al daño): Balandro 1, Goleta 2, Bergantín 3, Fragata 4 y Galeón 5 por costado, para que el abanico de fuego se entienda a simple vista
change.6_fx_nodes=separar el fuego y el humo del modelo dañado en nodos hijos fx_fire y fx_smoke para animarlos con partículas; el humo no debe superar 1.0 unidades sobre el palo más alto (hoy añade entre 1.4 y 2.1)
change.7_node_names=estructura de nodos con nombre: raíz = id del barco; hijos hull, sails, team, gunports y, solo en la variante dañada, fx_fire y fx_smoke; permite recolorear, ocultar y animar (hundimiento a 0 PV, retroceso al disparar)
change.8_readme=corregir el README (eslora real y escala) y sustituir las dos imágenes de vista previa, cuya cámara muestra los barcos aplanados
assets_pending=cofre cerrado y abierto con la tapa como pieza independiente (ver [Exploration.Visuals]), lingotes de plata, oro y platino y su pila, barril, palmera con animación de hundimiento, banderas de base de cada jugador, hexágonos de tierra de isla y de aguas someras, y las 5 cartas de rasgos de capitán

[Balance]
; Filosofia de balance (estilo StarCraft II): no existe un barco "mejor"; toda ventaja tiene un coste y toda estrategia tiene su contra.
design_principle=cada clase de barco debe tener un pro y un contra: mas agilidad = menos carga y menos aguante; menos agilidad = mas carga y mas aguante
mass_fleet_allowed=una flota de 6 barcos de la misma clase (por ejemplo 6 Galeones) es legal y no se limita con reglas; debe perder frente a una contra bien elegida (por ejemplo una flota agil que explore y deposite mas rapido o que aproveche los puntos ciegos de proa y popa)
persistence=los barcos comprados se conservan entre partidas SALVO que se hundan: un barco hundido (0 PV) desaparece para siempre del inventario del jugador. Los capitanes nunca se pierden: se hunden con su barco durante la partida pero vuelven al mazo del usuario al terminar. El oro ganado en partidas se gasta en la Fase de Compra con el limite de 6 barcos por partida
ship_loss_on_sink=permanent (solo los barcos hundidos; los barcos a flote y los de reserva sin desplegar se conservan)
captain_loss_on_sink=never (el capitan vuelve al mazo al final de la partida)
bankruptcy_reset=si el jugador no puede llegar a 3 barcos con lo que tiene (tiene menos de 3 barcos y su oro no alcanza para comprar los que le faltan, el mas barato cuesta 250), su oro pasa a 1600 como un jugador nuevo; conserva los barcos que le queden y todos sus capitanes
permadeath_rationale=en una version posterior habra barcos especiales que los jugadores querran cuidar; la perdida permanente tambien hace que el precio y el riesgo de cada barco importen aunque el oro no tenga techo
tuning_method=ajustar PA base, bodega, PV, defensa, dano, alcance y precios con simulaciones de bots (flotas mixtas frente a flotas de una sola clase), no con reglas artificiales
; Analisis de balance con el catalogo 1.0.14 (modelo simple de transporte y combate, sin viento ni giros):
finding.1=Transporte: los lingotes por activacion son parecidos entre clases (aprox. 1 a 2); el Galeon solo destaca en la isla central (12 lingotes) y en trayectos largos, y es el peor en islas normales de 6 lingotes con trayecto corto (1,50 frente a 2,00 del Balandro).
finding.2=(Catalogo 1.0.14-1.0.17) Combate: un Galeon hundia a un Balandro de un disparo a R1 (48 de dano frente a 40 PV; con 50 PV desde la 1.0.18 sobrevive) y un Balandro necesita 11 disparos para hundir un Galeon; hoy la flota pesada gana el combate y mantiene una economia comparable, asi que aun no tiene un contra claro.
finding.3=Con PA base 7/6/5/5/4 el Bergantin quedaba dominado por la Fragata (misma agilidad con menos de todo). Resuelto con la rejilla 8/7/6/5/4: cada clase tiene su nicho de transporte (por ejemplo, en trayecto de 10 PA a una isla de 6 lingotes el Bergantin lleva 1,50 por activacion frente a 1,20 de la Fragata).
finding.5=Simulaciones de bots (1.0.18, unas 15.000 partidas; paquete bots/ del monorepo): con el orden de turno fijo el Jugador 1 ganaba el 70 %; la velocidad (PA) decide la carrera por las islas y la flota de 6 Galeones era la peor (13-15 % de victorias, incluso hundiendo 4 barcos por partida). Con Galeon 5 PA y Balandro 50 PV la diferencia entre la mejor y la peor clase (6 barcos iguales) baja de 59 a unos 30 puntos. Subir la bodega de Fragata y Galeon no cambia nada (las islas normales dan 6 lingotes); bajar la de la Goleta a 4 la hunde. Con 1600 monedas, 6 Balandros gana mas partidas pero pierde unos 4 barcos por partida y acaba con menos oro neto.
finding.6=Simulaciones 1.0.20: con 6 barcos iguales, la diferencia entre la mejor y la peor clase baja de 24 a 11-13 puntos con el Balandro de bodega 5. Con 1600 monedas y los precios antiguos, 6 Balandros (1200) era la mejor flota (72 %) y la peor ganaba el 25 %; con Balandro 250 y Bergantin 500, entre 64 % y 38 %. Con reabastecimiento en la Ronda 8 el equilibrio entre clases se mantiene (13 frente a 11 puntos). Economia (40 jugadores x 20 partidas): el patrimonio crece unas 3400-4400 monedas por partida y la flota mas cara gana solo el 51-55 % (no es pagar para ganar); el premio de 600 no altera el equilibrio. Acortar la partida a 10 o 12 rondas empeoraba el equilibrio (favorece a los ligeros).
finding.7=Reabastecimiento (1.0.21): regenerando todas las islas cada jugador descargaba unas 4425 monedas por partida; regenerando la mitad, unas 3390. Con la mitad totalmente al azar, en el 75 % de las partidas un jugador tenia las islas nuevas al menos 1 hex mas cerca y ganaba el 61 %; igualando las distancias, eso ocurre en el 1 % de las partidas. El equilibrio entre clases se mantiene (diferencia de 13 puntos).
finding.4=Con presupuesto ilimitado el precio deja de contar si los barcos no se pierden; con la perdida permanente de barcos hundidos el coste de reposicion vuelve a pesar y desincentiva las flotas de Galeones que arriesgan combate sin contra.

[UI]
stage_resolution=1600x900 (escalado proporcional automático translate(-50%, -50%) scale(s))
left_panel=width: 196px, left: 10px, top: 100px (Tu Flota: 3 pares .pair donde cada carta de barco tiene a su lado derecho su hueco opcional de capitán, que modifica al barco de al lado, más la matriz de botones de acción; no invade el tablero)
right_panel=width: 196px, left: 1394px, top: 100px (Flota Enemiga: 3 pares de carta de barco + capitán a su lado; no invade el tablero)
fleet_slots_interaction=Durante la Pre-fase de Despliegue Inicial de 3 minutos (180 s), el jugador pincha en cada uno de los 3 huecos del panel izquierdo para elegir qué barco comprado va en ese hueco, colocar a su lado un capitán opcional de su mazo acumulado y situar el barco en las aguas someras de su base. Al terminar los 3 minutos, los 3 huecos quedan bloqueados para toda la partida y solo se reabre un hueco si el barco de ese hueco resulta hundido (permitiendo elegir un reemplazo de la Reserva y otro capitán acumulado en su mazo que no se haya hundido en esta partida).
popup_dismiss=Cualquier clic en los botones de acción cierra inmediatamente el popup de lingotes si estuviera abierto.

[UI.TopBar]
height=84px
grid_rows=80px (fijo para evitar que la rosa de los vientos empuje el contenido hacia abajo)
layout=grid-template-columns: 1fr auto 1fr (centrado matemático exacto de la rosa de los vientos)
compass_holder=Contenedor de 128x80px con el SVG de la rosa de los vientos en position:absolute (top: 6px) para sobresalir por abajo sin deformar la barra
timer_format=Icono SVG de cronómetro + número "20" (segundos de la activación en curso) en una sola línea (white-space: nowrap, sin letra "s")
right_warning=Zona roja (2 hex): cañones de base (-50% PV máx.)

[DevOrder]
step.1=Implementar paquete shared-engine (coordenadas cúbicas, catálogo oficial 250..1100, viento aleatorio en Ronda 1 y cambio cada 4 rondas con suelo de 3 PA, grafo Dijkstra con giro libre cada 2 hex rectos).
step.2=Implementar combate de cañón (abanicos, caída 100/66/33%, enfilada x1.5, defensa del barco, Doble Andanada por 2 PA + 1 PA = 3 PA en Fragata/Galeón), abordaje (50% ataque mutuo + intercambio/barril fuera de someras/tierra/bases), pérdida de carga y de capitán al hundirse, reparaciones (+15/+30 PV) y cañones de base (-50% PV máx.).
step.3=Implementar sistema de cuentas, monedero (1600 monedas iniciales), mazo acumulable y persistente de capitanes, matchmaking 1v1, Fase de Compra exclusiva (mínimo obligatorio de 3 barcos + reservas opcionales y capitanes aleatorios a 100 monedas o acumulados en el mazo) y Pre-fase de Despliegue Inicial de 3 minutos (180 s) en las aguas someras de la base.
step.4=Integrar cliente Vue 3 + Three.js + GSAP consumiendo eventos del servidor NestJS + Socket.io.
step.5=Mantener shared-engine alineado con este manifiesto (versión 0.3 = manifiesto 1.0.13; ver README del motor).
step.6=Importar los 10 modelos GLB de barcos según [Models3D] (escala por clase, nodos con nombre, color de equipo tintable, troneras y cambio de modelo intacto/dañado al <= 50% de PV).

[OpenDecisions]
adopted.1=Solo se compran barcos y capitanes en la Fase de Compra previa. Es obligatorio reunir al menos 3 barcos para poder jugar; no es obligatorio comprar reservas ni capitanes.
adopted.2=En la Fase de Juego hay una Pre-fase de Despliegue Inicial de 3 minutos (180 s) para establecer los 3 primeros barcos, colocar a su lado sus capitanes opcionales y situarlos en las aguas someras de la base. Al acabar los 3 minutos, ya no se pueden hacer cambios salvo que se hunda un barco y se escoja de la Reserva.
adopted.3=Comportamiento de los capitanes: valen 100 monedas, salen aleatoriamente, son opcionales, se pueden acumular en el mazo del usuario entre partidas, modifican al barco que tengan al lado, se hunden con su barco durante la partida actual y se recuperan íntegramente para la próxima partida.
adopted.4=El viento en la Ronda 1 es aleatorio (random) y cambia aleatoriamente cada 4 rondas (1, 5, 9 y 13), con +1 PA en popa y aleta, -1 PA en proa y mínimo de 3 PA.
adopted.5=Doble Andanada exclusiva de Fragata y Galeón con coste total de 3 PA: el primer costado disparado (babor o estribor) cuesta 2 PA y el segundo costado en la misma activación cuesta 1 PA adicional (2 + 1 = 3 PA).
adopted.6=Caída de daño por distancia fijada en 100% (R1), 66% (R2) y 33% (R3); enfilada x1.5; la defensa del barco aplica solo a cañonazos.
adopted.7=En el abordaje ambos barcos reciben el 50% del valor de ataque del otro; el barril por exceso de bodega aparece en un hexágono aleatorio de mar profundo (nunca en aguas someras, ni en tierra, ni en la zona de exclusión de 2 hex de las bases).
adopted.8=Si un barco se hunde (0 PV), sus 2 lingotes de mayor valor quedan en un barril en el hexágono del hundimiento y el resto se pierde; hundir barcos da 0 puntos extra (el barril hay que ir a recogerlo, así que no se premia el hundimiento en sí).
adopted.9=Reparar exige estar en aguas someras (+15 PV en isla neutral, +30 PV en base propia).
adopted.10=Presupuesto de flota sin límite artificial de 2500 monedas (max_fleet_budget=unlimited).
adopted.12=Confirmado: el Balandro mide el 54% del ancho del hexágono (escala 0.60 x 90%), no el 60% del diseño original.
adopted.13=Confirmado: al reparar por encima del 50% de PV máximos el barco vuelve al modelo intacto (el modelo se elige siempre según los PV actuales: <= 50% dañado, > 50% intacto).
adopted.14=Confirmado: colores de equipo azul #2f7bd9 (jugador 1) y rojo #d93a30 (jugador 2).
adopted.15=Confirmado: cada barco ocupa exactamente 1 hexágono.
adopted.17=Filosofia de balance estilo StarCraft II (ver [Balance]); una flota de 6 barcos iguales esta permitida.
adopted.18=Rejilla de PA base confirmada: 8/7/6/5/5 (Balandro, Goleta, Bergantin, Fragata, Galeon). Cambiada desde 8/7/6/5/4 en la 1.0.18 tras las simulaciones de bots (ver finding.5).
adopted.20=Red de seguridad: si un jugador se queda sin barcos suficientes y sin oro para recuperarlos, vuelve al oro inicial de 1600 monedas (bankruptcy_reset en [Balance]).
adopted.19=Los barcos hundidos desaparecen para siempre del inventario del jugador; los capitanes no se pierden nunca y vuelven al mazo al terminar la partida. Motivo: futuros barcos especiales que los jugadores querran cuidar.
adopted.16=Límites de flota: 3 barcos activos contra 3 en el tablero y un máximo de 6 barcos por partida (3 activos + hasta 3 de reserva). El presupuesto no tiene techo: se gasta el oro que se tenga (1600 monedas en la primera partida y, después, lo ganado en partidas). Las reservas solo entran cuando se hunde un barco activo (1 sustituto por hueco vacío). El capitán se hunde con su barco y no se reasigna en esa partida.
adopted.11=Modelos 3D de barcos en GLB con la especificación y los 8 cambios requeridos de [Models3D]: escala relativa al Galeón (90% del diámetro del hexágono), color de equipo tintable, troneras decorativas por costado, nodos con nombre y fuego/humo separados.
pending.2=Resuelto al reves en la 1.0.18: los bots mostraron que la flota pesada era la mas debil (ver finding.5); se sube el Galeon a 5 PA.
pending.3=Resuelto en la 1.0.22: la isla central se queda en 12 lingotes. Con las reglas de la 1.0.21, 16 lingotes empeoraban el equilibrio entre clases (diferencia de 17 puntos frente a 13, con 80 partidas por cruce).
pending.5=Resuelto en la 1.0.23 con los turnos barco a barco y apertura alterna (ver turn_structure): el Jugador 1 gana el 49 % ± 2,6 de las partidas espejo y el equilibrio entre clases no cambia (diferencia de 13 puntos).
adopted.25=Balandro con bodega 5 y precio 250; Bergantin a 500 (ver finding.6).
adopted.26=Reabastecimiento en la Ronda 8 de la mitad de las islas (3 de 7), al azar pero a la misma distancia media de las dos bases (ver refill_round y finding.7).
adopted.27=Cobro: 100 % de lo descargado + 600 monedas para el ganador de la partida (ver match_payout).
adopted.24=Islas normales de 8 lingotes (antes 6): con 6 la bodega de Fragata (8) y Galeon (10) casi no se aprovechaba y la Goleta dominaba; con 8 la diferencia entre la mejor y la peor clase baja de 31 a 24 puntos en las simulaciones. Hay un 25 % mas de oro por partida (60 lingotes frente a 48). Las islas de tamanos mezclados (5/8 o 4/10 lingotes) no mejoraban el equilibrio.
pending.4=Capitanes aparcados: Lobo de Mar (+1 PA) esta muy por encima (80 % de victorias con 3 iguales) y Maestro Artillero no aporta nada.
adopted.21=Turnos barco a barco (20 s por activación), alternando jugadores, y el jugador que abre la ronda también se alterna (ver turn_structure).
adopted.22=Hundimiento: barril con los 2 lingotes de mayor valor en el hexágono del hundimiento, sin intercambio (ver sink_barrel).
adopted.23=Balandro 50 PV y Galeon 5 PA (ver finding.5).

[TestVectors]
; Vector 1: Fase de Compra (mínimo 3 barcos obligatorios) + Mazo Acumulable de Capitanes + Pre-fase de 3 min
first_time_lobby.1=Usuario nuevo se registra -> recibe 1600 monedas -> en la Fase de Compra está obligado a reunir al menos 3 barcos: adquiere Fragata (800), Goleta (350), Goleta (350) y 1 Capitán aleatorio (100) que se guarda en su mazo = 1600 monedas exactas (en futuras partidas podrá seguir comprando capitanes a 100 monedas y acumularlos en su mazo junto con los anteriores). Entra a la Fase de Juego -> durante la Pre-fase de 3 minutos (180 s) pincha en los 3 huecos, asigna sus 3 barcos, coloca el capitán al lado de la Fragata (modificando únicamente los atributos de esa Fragata) y sitúa los barcos en las aguas someras de su base. Al terminar los 3 minutos, la alineación queda bloqueada y empieza la Ronda 1 con viento aleatorio.

; Vector 2: Cálculo de PA con viento aleatorio en Ronda 1, Popa, Aleta y suelo mínimo de 3 PA
wind_pa.1=En Ronda 1 el servidor sortea viento aleatorio (ej. Este, dir 0). Galeón (pa_base=5) con viento en Popa (0°) o Aleta (60°) -> 5 + 1 = 6 PA. Con viento de Proa (180°) -> max(3, 5 - 1) = 4 PA. Goleta (pa_base=7) con Proa -> 6 PA; con el suelo de 3 PA solo afectaría a un barco de pa_base 3. Fragata (pa_base=5) con Popa/Aleta -> 6 PA.

; Vector 3: Daño de cañones con distancia 100%/66%/33%, enfilada x1.5 y defensa del objetivo
fire_calc.1=Galeón (ataque 50) dispara a Bergantín (defensa 15%) a Rango 2 (factor 0.66) sin enfilada (1.0): round(50 * 0.66 * 1.0 * (1 - 0.15)) = round(33 * 0.85) = 28 PV de daño. Si dispara en enfilada (x1.5) a Rango 1 (1.0): round(50 * 1.0 * 1.5 * 0.85) = 64 PV de daño.

; Vector 4: Doble Andanada por 3 PA totales (2 PA el 1.º + 1 PA el 2.º) exclusiva de Fragata y Galeón
double_broadside.1=Un Galeón con 4 PA dispara primero por Babor: gasta 2 PA (le quedan 2 PA). A continuación usa su Doble Andanada para disparar por Estribor en la misma activación: como ya disparó un costado, el segundo costado cuesta solo 1 PA (total 2 + 1 = 3 PA gastados; le queda 1 PA para moverse). Un Bergantín (double_broadside=false) tras disparar por Babor (2 PA) tiene bloqueado el disparo por Estribor en esa misma activación.

; Vector 5: Daño mutuo en abordaje (50% ataque) + robo sin barril (2 huecos libres)
boarding_case_a.1=Galeón (ataque 50, bodega 8/10) aborda a Bergantín (ataque 30, bodega con Platino 150 y Oro 100): Galeón sufre 15 PV (50% de 30) y Bergantín sufre 25 PV (50% de 50). Como ambos sobreviven y el Galeón tiene 2 huecos libres, carga Platino y Oro (10/10) y NO se genera barril.

; Vector 6: Abordaje con 1 solo hueco libre -> barril de 1 lingote fuera de someras/tierra/bases
boarding_case_b.1=Galeón (bodega 9/10) aborda a Bergantín (con Platino 150 y Oro 100): el Platino llena el último hueco libre (10/10) y el Oro activa la regla de bodega llena, arrojando un barril con 1 lingote a un hexágono aleatorio de mar profundo (nunca en aguas someras, ni en tierra, ni a <= 2 hex de una base).

; Vector 7: Abordaje con bodega llena (10/10) -> intercambio o descarte en barril de 2 lingotes
boarding_case_c.1=Galeón (10/10, cuyos 2 lingotes menores son Plata 50 y Plata 50) aborda a Bergantín (con Oro 100 y Plata 50): cambia Plata por Oro y Plata por Plata; las dos Platas desplazadas caen al mar en un barril de 2 lingotes en mar profundo. Si el Galeón tuviera 10 Platinos (150) y el atacado 2 Platas (50), el Galeón no toca su bodega y las 2 Platas del atacado caen al mar en un barril.

; Vector 8: Hundimiento de barco -> capitán se hunde con su barco (recuperable en el mazo para la próxima partida), barril con los 2 mejores lingotes y pérdida del resto
sinking_loss.1=Un Bergantín que tiene a su lado la carta del capitán "Lobo de Mar" (+1 PA a ese Bergantín) y en bodega Oro 100, Plata 50, Plata 50 y Plata 50 cae a 0 PV -> se hunde en el acto, el Oro y una Plata (sus 2 lingotes de mayor valor) quedan en un barril en ese mismo hexágono y las otras 2 Platas se pierden en el fondo del mar, el atacante recibe 0 monedas de bonificación por el hundimiento y ese capitán "Lobo de Mar" se hunde con su barco (no puede reasignarse al barco de reserva que entre en esta partida, aunque el jugador sí podría asignar otro capitán distinto que tuviera acumulado en su mazo). Al terminar la partida, el mazo del usuario recupera automáticamente el capitán hundido para la próxima partida.

; Vector 9: Cañones de base (-50% PV máx.) con barco intacto y barco ya dañado
base_cannon.1=Galeón (120 PV máx.) termina su activación a 2 hex de la base enemiga: si tenía 120/120 PV pierde 60 PV y queda en 60/120 PV (advertencia). Si entra teniendo 60/120 PV (o 45/120 PV), pierde 60 PV, cae a 0 PV, se hunde con su capitán y pierde su carga. Si entra con 95/120 PV, pierde 60 PV y sobrevive con 35/120 PV.

; Vector 10: Reparación exclusiva en aguas someras (+15 PV isla / +30 PV base)
repair_check.1=Fragata con 60/100 PV en mar profundo (deep) tiene el botón Reparar deshabilitado. Al entrar en aguas someras de isla neutral puede gastar su activación para subir a 75/100 PV (+15 PV). En aguas someras de su propia base sube a 90/100 PV (+30 PV).

; Vector 11: Abanico de disparo y Punto Ciego en Proa/Popa (Maniobra en T)
broadside_blindspot.1=Galeón en (0,0,0) mirando al Este (dir 0): su Babor cubre (0,+1,-1) y (+1,0,-1) a R1; su Estribor cubre (0,-1,+1) y (-1,0,+1) a R1. Los hexágonos de Proa (+1,-1,0) y Popa (-1,+1,0) tienen 0 cañones del Galeón. Un Balandro en (-1,+1,0) orientado al NE (dir 5) está a salvo del Galeón, tiene al Galeón en su propio abanico de estribor y puede dispararle y abordarlo.

; Vector 12: Validación de adyacencia de aguas someras
shallow_validation.1=Cualquier hexágono marcado como shallow tiene cube_distance == 1 respecto a algún hexágono land de su misma isla o respecto a una base.

; Vector 13: Escala y orientación de los modelos 3D
model_scale.1=Con hex_radius_world 1.15 el hexágono mide 1.99 de cara a cara: el Galeón (escala 1.00) llega a 0.90 por proa y por popa (eslora total 1.79) y el Balandro (0.60) a 0.54; ningún punto de ningún modelo sale de ±0.996 a lo largo de la proa.
model_orientation.1=Un barco con bowDir = 1 (Sureste) recibe rotation.y = -PI/3: su proa local +X apunta en mundo a (0.5, 0, 0.866), hacia el Sureste.

; Vector 14: Cambio de modelo por daño
model_damage_swap.1=Galeón de 120 PV: con 61 PV se muestra galleon_galeon.glb; con 60 PV o menos (<= 50%) se muestra galleon_galeon_damaged.glb.
ship_permadeath.1=Un jugador entra con 2 Galeones y 1 Goleta en sus 3 huecos activos y 1 Balandro de reserva. Durante la partida se hunde un Galeon con su capitan Contrabandista y el Balandro lo reemplaza. Al terminar la partida el inventario tiene 1 Galeon, 1 Goleta y 1 Balandro (el Galeon hundido desaparece) y el Contrabandista vuelve al mazo de capitanes.
pa_grid.1=PA base 8/7/6/5/5: un Balandro con viento en proa (-1) activa con 7 PA; un Galeon con viento en proa activa con 4 PA.
bankruptcy.1=Un jugador con 2 Balandros y 200 monedas no puede comprar un tercer barco (cuesta al menos 250): su oro pasa a 1600 y conserva los 2 Balandros y sus capitanes. Un jugador con 2 Balandros y 250 monedas si puede comprar un tercero y no se reinicia.
match_payout.1=Al terminar, el Jugador 1 ha descargado 2400 y tiene 200 en bodega (puntuación 2500); el Jugador 2 ha descargado 2100 y tiene 1000 en bodega (puntuación 2600): gana el Jugador 2, que cobra 2100 + 600 = 2700; el Jugador 1 cobra 2400.
refill.1=Al empezar la Ronda 8 se eligen 3 islas a la misma distancia media de las dos bases (por ejemplo, la central y dos normales). Una de ellas, ya explorada y con 2 lingotes en el cofre, vuelve a estar sin explorar: esos 2 lingotes desaparecen y el siguiente barco que la explore (2 PA) abre un cofre nuevo de 8 lingotes. Una isla no elegida que conservara 3 lingotes los sigue teniendo.
