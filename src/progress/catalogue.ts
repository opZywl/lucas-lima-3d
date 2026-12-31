import type { Text } from '../types'

export type GroupId = 'explore' | 'drive' | 'stunts' | 'havoc' | 'events' | 'folio' | 'winter' | 'beach' | 'peaks' | 'ether' | 'dragons' | 'secrets'

export interface Group {
  id: GroupId
  name: Text
  icon: string
}

export interface Goal {
  id: string
  group: GroupId
  title: Text
  hint: Text
  total: number
  stat: string
  icon?: string
  hidden?: boolean
  unit?: 'km' | 'm' | 'min' | 's' | 'km/h'
  tell?: number[]
}

export const groups: Group[] = [
  { id: 'explore', name: { en: 'Exploring', pt: 'Exploração' }, icon: 'map' },
  { id: 'drive', name: { en: 'Driving', pt: 'Direção' }, icon: 'wheel' },
  { id: 'stunts', name: { en: 'Stunts', pt: 'Manobras' }, icon: 'boost' },
  { id: 'havoc', name: { en: 'Destruction', pt: 'Destruição' }, icon: 'bomb' },
  { id: 'events', name: { en: 'Events', pt: 'Eventos' }, icon: 'flag' },
  { id: 'folio', name: { en: 'Portfolio', pt: 'Portfólio' }, icon: 'projects' },
  { id: 'winter', name: { en: 'Winter', pt: 'Inverno' }, icon: 'snow' },
  { id: 'beach', name: { en: 'Beach', pt: 'Praia' }, icon: 'sun' },
  { id: 'peaks', name: { en: 'Highlands', pt: 'Serra' }, icon: 'peak' },
  { id: 'ether', name: { en: 'Mystic', pt: 'Místico' }, icon: 'wand' },
  { id: 'dragons', name: { en: 'Dragons', pt: 'Dragões' }, icon: 'wing' },
  { id: 'secrets', name: { en: 'Secrets', pt: 'Segredos' }, icon: 'question' }
]

type Words = [title: string, hint: string]
type More = Partial<Pick<Goal, 'icon' | 'hidden' | 'unit' | 'tell'>>

const goal = (group: GroupId, id: string, stat: string, total: number, en: Words, pt: Words, more: More = {}): Goal => ({ id, group, stat, total, title: { en: en[0], pt: pt[0] }, hint: { en: en[1], pt: pt[1] }, ...more })

export const goals: Goal[] = [
  goal('explore', 'tour', 'tour', 5, ['FIVE POINTS.', 'Drive into all five biomes.'], ['CINCO PONTAS.', 'Passe pelos cinco biomas.']),
  goal('explore', 'places10', 'places', 10, ['TOURIST.', 'Find 10 places.'], ['TURISTA.', 'Ache 10 lugares.'], { icon: 'pin' }),
  goal('explore', 'places25', 'places', 25, ['LOCAL.', 'Find 25 places.'], ['MORADOR.', 'Ache 25 lugares.'], { icon: 'pin' }),
  goal('explore', 'placesAll', 'places', 40, ['NO QUESTION MARKS.', 'Find every place on the map.'], ['SEM INTERROGAÇÃO.', 'Ache todos os lugares do mapa.'], { icon: 'pin' }),
  goal('explore', 'follow', 'follow', 1, ['TURN LEFT NOW.', 'Pick a place on the map and get there.'], ['VIRE À ESQUERDA.', 'Escolha um lugar no mapa e chegue lá.'], { icon: 'locate' }),
  goal('explore', 'gems', 'gems', 44, ['POCKETS FULL.', 'Find every collectible.'], ['BOLSOS CHEIOS.', 'Ache todos os colecionáveis.'], { icon: 'gem', tell: [22, 33] }),
  goal('explore', 'bridges', 'bridges', 3, ['OVER IT.', 'Cross the three road bridges.'], ['POR CIMA.', 'Cruze as três pontes da estrada.'], { icon: 'arch' }),
  goal('explore', 'tunnels', 'tunnels', 2, ['LIGHTS WOULD HELP.', 'Drive through both tunnels.'], ['ACENDE O FAROL.', 'Passe pelos dois túneis.'], { icon: 'arch' }),
  goal('explore', 'lookout', 'at:lookout', 1, ['NICE VIEW, NO SIGNAL.', 'Reach the lookout in the east.'], ['BOA VISTA, SEM SINAL.', 'Chegue ao mirante do leste.'], { icon: 'locate' }),

  goal('drive', 'km1', 'km', 1, ['AROUND THE BLOCK.', 'Drive 1 km.'], ['ALI NA ESQUINA.', 'Dirija 1 km.'], { unit: 'km' }),
  goal('drive', 'km10', 'km', 10, ['ALMOST THERE.', 'Drive 10 km.'], ['JÁ ESTAMOS CHEGANDO.', 'Dirija 10 km.'], { unit: 'km', tell: [5] }),
  goal('drive', 'km50', 'km', 50, ['OIL CHANGE.', 'Drive 50 km.'], ['TROCA DE ÓLEO.', 'Dirija 50 km.'], { unit: 'km', tell: [25] }),
  goal('drive', 'horn', 'horn', 25, ['SORRY, NEIGHBORS.', 'Honk 25 times.'], ['FOI MAL, VIZINHOS.', 'Buzine 25 vezes.'], { icon: 'horn', tell: [10] }),
  goal('drive', 'horn100', 'horn', 100, ['STUCK HORN.', 'Honk 100 times.'], ['BUZINA EMPERRADA.', 'Buzine 100 vezes.'], { icon: 'horn', tell: [50] }),
  goal('drive', 'speed', 'speed', 130, ['THE SIGN SAID 60.', 'Go over 130 km/h.'], ['A PLACA DIZIA 60.', 'Passe de 130 km/h.'], { unit: 'km/h', icon: 'boost' }),
  goal('drive', 'drift', 'drift', 4, ['SIDEWAYS.', 'Hold a drift for 4 seconds.'], ['DE LADO.', 'Segure uma derrapagem por 4 segundos.'], { unit: 's' }),
  goal('drive', 'lap', 'laps', 1, ['AROUND AND BACK.', 'Finish a lap.'], ['VOLTA COMPLETA.', 'Complete uma volta.'], { icon: 'timer' }),
  goal('drive', 'fastlap', 'fastlap', 1, ['LATE FOR DINNER.', 'Finish a lap in under 1:40.'], ['ATRASADO PRO JANTAR.', 'Complete uma volta em menos de 1:40.'], { icon: 'timer' }),
  goal('drive', 'reverse', 'reverse', 300, ['WRONG GEAR.', 'Drive 300 meters in reverse.'], ['MARCHA ERRADA.', 'Ande 300 metros de ré.'], { unit: 'm', tell: [150] }),
  goal('drive', 'halfhour', 'minutes', 30, ['FIVE MORE MINUTES.', 'Play for 30 minutes.'], ['SÓ MAIS CINCO MINUTOS.', 'Jogue por 30 minutos.'], { unit: 'min', icon: 'now' }),

  goal('stunts', 'hop', 'hop', 50, ['FLEA.', 'Make the car hop 50 times.'], ['PULGA.', 'Dê 50 pulinhos com o carro.'], { icon: 'up', tell: [25] }),
  goal('stunts', 'lowrider', 'lowrider', 1, ['MIND THE BUMPER.', 'Play with the suspension.'], ['OLHA O PARA-CHOQUE.', 'Brinque com a suspensão.'], { icon: 'car' }),
  goal('stunts', 'leap', 'leap', 25, ['NO RUNWAY.', 'Fly 25 meters with the car.'], ['SEM PISTA.', 'Voe 25 metros com o carro.'], { unit: 'm' }),
  goal('stunts', 'leap50', 'leap', 50, ['CALL THE TOWER.', 'Fly 50 meters with the car.'], ['AVISA A TORRE.', 'Voe 50 metros com o carro.'], { unit: 'm' }),
  goal('stunts', 'air', 'air', 5, ['IN-FLIGHT MEAL.', 'Spend 5 minutes in the air in total.'], ['SERVIÇO DE BORDO.', 'Some 5 minutos no ar.'], { unit: 'min', tell: [2.5] }),
  goal('stunts', 'front', 'front', 1, ['NOSE FIRST.', 'Do a front flip and land on your wheels.'], ['DE CARA.', 'Dê uma cambalhota para a frente e caia em pé.'], { icon: 'respawn' }),
  goal('stunts', 'back', 'back', 1, ['HEAD OVER WHEELS.', 'Do a back flip and land on your wheels.'], ['DE COSTAS.', 'Dê uma cambalhota para trás e caia em pé.'], { icon: 'respawn' }),
  goal('stunts', 'roll', 'side', 1, ['CORKSCREW.', 'Do a barrel roll and land on your wheels.'], ['SACA-ROLHA.', 'Gire de lado no ar e caia em pé.'], { icon: 'respawn' }),
  goal('stunts', 'double', 'turns', 2, ['AGAIN, AGAIN.', 'Do two flips in the same jump.'], ['DE NOVO, DE NOVO.', 'Dê duas cambalhotas no mesmo salto.'], { icon: 'respawn' }),
  goal('stunts', 'turtle', 'turtle', 1, ['TURTLE.', 'End up with the wheels in the air.'], ['TARTARUGA.', 'Fique de rodas para cima.'], { icon: 'car' }),
  goal('stunts', 'turtles', 'turtlelong', 10, ['LOOKING AT CLOUDS.', 'Hold the handbrake and stay upside down for 10 seconds.'], ['VENDO AS NUVENS.', 'Segure o freio de mão e fique 10 segundos de rodas para cima.'], { unit: 's', icon: 'car' }),

  goal('havoc', 'bomb', 'bomb', 1, ['WHO LEFT THIS HERE.', 'Set off a bomb.'], ['QUEM DEIXOU ISSO AQUI.', 'Exploda uma bomba.']),
  goal('havoc', 'bomb25', 'bomb', 25, ['ROAD WORKS.', 'Set off 25 bombs.'], ['OBRA NA PISTA.', 'Exploda 25 bombas.'], { tell: [10] }),
  goal('havoc', 'bomb100', 'bomb', 100, ['INSURANCE CLAIM.', 'Set off 100 bombs.'], ['O SEGURO NÃO COBRE.', 'Exploda 100 bombas.'], { tell: [50, 75] }),
  goal('havoc', 'chain', 'chain', 5, ['ONE THING LED TO ANOTHER.', 'Make five bombs go off in a chain.'], ['UMA COISA LEVOU À OUTRA.', 'Exploda cinco bombas em cadeia.']),
  goal('havoc', 'blown', 'blown', 1, ['FREE RIDE.', 'Get thrown by an explosion.'], ['CARONA.', 'Seja jogado longe por uma explosão.'], { icon: 'car' }),
  goal('havoc', 'wreck', 'wreck', 1, ['WRITE-OFF.', 'Blow up your own car.'], ['PERDA TOTAL.', 'Exploda o próprio carro.'], { icon: 'car' }),
  goal('havoc', 'crash', 'crash', 20, ['JUST A SCRATCH.', 'Crash hard 20 times.'], ['SÓ UM ARRANHÃO.', 'Bata forte 20 vezes.'], { icon: 'car', tell: [10] }),
  goal('havoc', 'typo', 'letters', 1, ['TYPO.', 'Knock down one letter of the name.'], ['ERRO DE DIGITAÇÃO.', 'Derrube uma letra do nome.'], { icon: 'text' }),
  goal('havoc', 'letters', 'letters', 9, ['NAME DROPPING.', 'Knock down all nine letters.'], ['NOME NO CHÃO.', 'Derrube as nove letras do nome.'], { icon: 'text', tell: [5] }),
  goal('havoc', 'strike', 'strike', 1, ['TEN DOWN.', 'Knock down all ten pins at once.'], ['DEZ NO CHÃO.', 'Derrube os dez pinos de uma vez.'], { icon: 'pins' }),
  goal('havoc', 'goal', 'goal', 1, ['NICE SHOT.', 'Score a goal with the car.'], ['BELO CHUTE.', 'Faça um gol com o carro.'], { icon: 'ball' }),
  goal('havoc', 'hattrick', 'goal', 3, ['HAT TRICK.', 'Score three goals.'], ['PEDE MÚSICA.', 'Faça três gols.'], { icon: 'ball' }),

  goal('events', 'witness', 'seen', 1, ['WHAT IS THAT NOISE.', 'Be there when an event starts.'], ['QUE BARULHO É ESSE.', 'Esteja lá quando um evento começar.']),
  goal('events', 'won', 'won', 1, ['BEGINNER’S LUCK.', 'Win an event.'], ['SORTE DE PRINCIPIANTE.', 'Vença um evento.'], { icon: 'trophy' }),
  goal('events', 'wonAll', 'won', 16, ['NOTHING ON TV.', 'Win every kind of event.'], ['NADA NA TV.', 'Vença todos os eventos.'], { icon: 'trophy' }),
  goal('events', 'wins10', 'wins', 10, ['RESERVED SEAT.', 'Win 10 events.'], ['LUGAR MARCADO.', 'Vença 10 eventos.'], { icon: 'trophy', tell: [5] }),

  goal('folio', 'gallery1', 'gallery', 1, ['KNOCK, KNOCK.', 'Open a project.'], ['TOC, TOC.', 'Abra um projeto.']),
  goal('folio', 'gallery', 'gallery', 15, ['WINDOW SHOPPER.', 'Open every project.'], ['SÓ OLHANDO.', 'Abra todos os projetos.'], { tell: [5, 10] }),
  goal('folio', 'trail', 'trail', 6, ['THE LONG WAY UP.', 'Read every stop of the career trail.'], ['SUBIDA LONGA.', 'Leia todas as paradas da trilha da carreira.'], { icon: 'job', tell: [3] }),
  goal('folio', 'papers', 'papers', 1, ['STAMPED.', 'Look at the certificates.'], ['COM CARIMBO.', 'Veja os certificados.'], { icon: 'certificate' }),
  goal('folio', 'socials', 'socials', 1, ['FIND ME ELSEWHERE.', 'See where else to find me.'], ['ME ACHA LÁ.', 'Veja onde mais me achar.'], { icon: 'link' }),
  goal('folio', 'tools', 'tools', 1, ['TOOLBOX.', 'See what I work with.'], ['CAIXA DE FERRAMENTAS.', 'Veja com o que eu trabalho.'], { icon: 'stack' }),
  goal('folio', 'about', 'about', 2, ['WHO IS DRIVING.', 'Read about me and what I am up to.'], ['QUEM ESTÁ DIRIGINDO.', 'Leia sobre mim e o que ando fazendo.'], { icon: 'about' }),
  goal('folio', 'gift', 'gift', 1, ['UNWRAPPED.', 'Open a gift in the village.'], ['DESEMBRULHADO.', 'Abra um presente na vila.'], { icon: 'gift' }),
  goal('folio', 'photo', 'photo', 1, ['HOLD STILL.', 'Save a picture in photo mode.'], ['NÃO SE MEXE.', 'Salve uma foto no modo foto.'], { icon: 'photo' }),

  goal('winter', 'snow', 'snow', 1, ['NO CHAINS.', 'Drive 1 km on snow.'], ['SEM CORRENTE.', 'Dirija 1 km na neve.'], { unit: 'km' }),
  goal('winter', 'ice', 'ice', 200, ['NO BRAKES.', 'Drive 200 meters on ice.'], ['SEM FREIO.', 'Ande 200 metros no gelo.'], { unit: 'm' }),
  goal('winter', 'skate', 'skate', 3, ['FIGURE SKATING.', 'Slide sideways on the ice for 3 seconds.'], ['PATINAÇÃO ARTÍSTICA.', 'Deslize de lado no gelo por 3 segundos.'], { unit: 's' }),
  goal('winter', 'coldshot', 'coldshot', 1, ['COLD SHOT.', 'Score a goal on the frozen lake.'], ['GOL GELADO.', 'Faça um gol no lago congelado.'], { icon: 'ball' }),
  goal('winter', 'winterAll', 'places:natal', 8, ['KNOWS EVERY CHIMNEY.', 'Find every place in the snow.'], ['CONHECE CADA CHAMINÉ.', 'Ache todos os lugares da neve.'], { icon: 'pin' }),

  goal('beach', 'splash', 'splash', 1, ['NOW IT IS A BOAT.', 'Drive into deep water.'], ['AGORA É BARCO.', 'Entre com o carro na água funda.'], { icon: 'wave' }),
  goal('beach', 'swim', 'swim', 30, ['FREESTYLE.', 'Spend 30 seconds in the water.'], ['NADO LIVRE.', 'Some 30 segundos dentro da água.'], { unit: 's', icon: 'wave' }),
  goal('beach', 'sail', 'sail', 3, ['CAPTAIN.', 'Sail 3 km.'], ['CAPITÃO.', 'Navegue 3 km.'], { unit: 'km', icon: 'wave' }),
  goal('beach', 'ashore', 'ashore', 4, ['DRY LAND.', 'Leave the water by 4 different ramps.'], ['TERRA FIRME.', 'Saia da água por 4 rampas diferentes.'], { icon: 'flag' }),
  goal('beach', 'around', 'around', 1, ['AROUND THE WORLD.', 'Sail all the way around the island.'], ['VOLTA AO MUNDO.', 'Dê a volta na ilha inteira pela água.'], { icon: 'globe' }),
  goal('beach', 'sand', 'sand', 1, ['SAND IN EVERYTHING.', 'Drive 1 km on the sand.'], ['AREIA ATÉ NO BOLSO.', 'Dirija 1 km na areia.'], { unit: 'km' }),
  goal('beach', 'pier', 'at:pier', 1, ['END OF THE ROAD.', 'Drive to the tip of the pier.'], ['FIM DA LINHA.', 'Vá até a ponta do píer.'], { icon: 'pin' }),
  goal('beach', 'lighthouse', 'at:lighthouse', 1, ['SOMEONE LEFT IT ON.', 'Reach the lighthouse.'], ['ESQUECERAM ACESO.', 'Chegue ao farol.'], { icon: 'pin' }),
  goal('beach', 'beachAll', 'places:praia', 8, ['TAN LINES.', 'Find every place on the coast.'], ['MARCA DE SOL.', 'Ache todos os lugares da costa.'], { icon: 'pin' }),

  goal('peaks', 'summit', 'at:summit', 1, ['NOW WHAT.', 'Reach the summit.'], ['E AGORA.', 'Chegue ao topo da serra.']),
  goal('peaks', 'freefly', 'freefly', 1, ['STEP ASIDE.', 'Jump off the ramp at the summit.'], ['DÁ LICENÇA.', 'Salte da rampa do topo.'], { icon: 'boost' }),
  goal('peaks', 'waterfall', 'at:waterfall', 1, ['COLD SHOWER.', 'Get close to the waterfall.'], ['BANHO FRIO.', 'Chegue perto da cachoeira.'], { icon: 'wave' }),
  goal('peaks', 'ford', 'ford', 1, ['WET SHORTCUT.', 'Put the wheels in the highland river.'], ['ATALHO MOLHADO.', 'Ponha as rodas no rio da serra.'], { icon: 'wave' }),
  goal('peaks', 'barrel', 'barrel', 1, ['NO BARREL NEEDED.', 'Go over the waterfall as a boat.'], ['NEM PRECISOU DE BARRIL.', 'Desça a cachoeira de barco.'], { icon: 'wave' }),
  goal('peaks', 'descent', 'descent', 1, ['DOWNSTREAM.', 'Ride the river from the snow to the sea.'], ['RIO ABAIXO.', 'Desça o rio da neve até o mar.'], { icon: 'wave' }),
  goal('peaks', 'mud', 'mud', 100, ['I WILL WASH IT LATER.', 'Drive 100 meters on dirt.'], ['DEPOIS EU LAVO.', 'Ande 100 metros na terra.'], { unit: 'm' }),
  goal('peaks', 'peaksAll', 'places:serra', 8, ['BOOTS WORN OUT.', 'Find every place in the highlands.'], ['SOLA GASTA.', 'Ache todos os lugares da serra.'], { icon: 'pin' }),

  goal('ether', 'nighttrain', 'nighttrain', 1, ['MIND THE GAP.', 'Ride the night train all the way around.'], ['OLHE O VÃO.', 'Dê uma volta inteira no trem noturno.'], { icon: 'timer' }),
  goal('ether', 'carpettaxi', 'carpettaxi', 1, ['KEEP THE CHANGE.', 'Let the carpet taxi carry the car.'], ['PODE FICAR COM O TROCO.', 'Deixe o tapete-táxi levar o carro.'], { icon: 'locate' }),
  goal('ether', 'griffinlift', 'griffinlift', 1, ['RIDE SHARE.', 'Get carried by the griffin.'], ['CARONA DE BICO.', 'Pegue carona com o grifo.'], { icon: 'wing' }),
  goal('ether', 'underaether', 'underaether', 1, ['MIND THE STARS.', 'Pass under the guardian of the ether.'], ['CÉU DE QUATRO PATAS.', 'Passe por baixo do guardião do éter.'], { icon: 'star' }),
  goal('ether', 'etherrain', 'etherrain', 1, ['RETURN TO SENDER.', 'Give the guardian of the ether his fallen stars back.'], ['DEVOLVA AO REMETENTE.', 'Devolva ao guardião do éter as estrelas que caíram.'], { icon: 'star' }),
  goal('ether', 'safemode', 'safemode', 1, ['SAFE MODE.', 'Enter the castle where no monster gets in.'], ['MODO SEGURO.', 'Entre no castelo onde monstro não entra.'], { icon: 'haven' }),
  goal('ether', 'flowerbomb', 'flowerbomb', 1, ['FLOWER POWER.', 'Let a bomb go off inside the safe castle.'], ['BOMBA DE CHEIRO.', 'Deixe uma bomba explodir no castelo seguro.'], { icon: 'gift' }),
  goal('ether', 'nobody', 'nobody', 1, ['NOBODY SAW HIM.', 'Find the man with the cloak in the vanished forest.'], ['NINGUÉM VIU.', 'Ache o homem da capa na floresta desaparecida.'], { icon: 'question' }),
  goal('ether', 'wands', 'wands', 6, ['READ THE MANUAL FIRST.', 'Try all six wands.'], ['LEIA O MANUAL ANTES.', 'Experimente as seis varinhas.'], { icon: 'wand', tell: [3] }),
  goal('ether', 'otherside', 'otherside', 1, ['THE OTHER SIDE.', 'Drive through a magic mirror.'], ['DO LADO DE LÁ.', 'Atravesse um espelho mágico.'], { icon: 'globe' }),
  goal('ether', 'etherAll', 'places:mistico', 8, ['LOGIC ENDS HERE.', 'Find every place in the mystic land.'], ['A LÓGICA ACABOU.', 'Ache todos os lugares do bioma místico.'], { icon: 'pin' }),

  goal('dragons', 'dragon', 'kin', 1, ['THAT WAS NO CLOUD.', 'Meet a dragon.'], ['NÃO ERA NUVEM.', 'Encontre um dragão.']),
  goal('dragons', 'dragons', 'kin', 8, ['FAMILY PHOTO.', 'Meet every dragon and every giant.'], ['FOTO DE FAMÍLIA.', 'Encontre todos os dragões e gigantes.'], { icon: 'photo', tell: [3] }),
  goal('dragons', 'escort', 'breu:escort', 1, ['SOMEONE IS FOLLOWING.', 'Sail with Breu, the night dragon, beside you.'], ['TEM ALGUÉM ATRÁS.', 'Navegue com o Breu, o dragão da noite, ao seu lado.'], { icon: 'locate' }),
  goal('dragons', 'vanish', 'breu:gone', 1, ['IT WAS RIGHT THERE.', 'See Breu vanish in a lightning strike.'], ['TAVA ALI AGORA.', 'Veja o Breu sumir num raio.'], { icon: 'star' }),
  goal('dragons', 'bolt', 'breu:bolt', 1, ['NOT THE WEATHER.', 'See Breu throw lightning.'], ['NÃO É CHUVA.', 'Veja o Breu soltar um raio.'], { icon: 'boost' }),
  goal('dragons', 'zapped', 'breu:strike', 1, ['POWER CUT.', 'See Breu hit a ship.'], ['QUEDA DE ENERGIA.', 'Veja o Breu acertar um navio.'], { icon: 'ship' }),
  goal('dragons', 'zappedTwo', 'breu:chain', 1, ['TWO FOR ONE.', 'See one bolt jump to a second ship.'], ['LEVE DOIS.', 'Veja um raio pular para um segundo navio.'], { icon: 'ship' }),
  goal('dragons', 'debut', 'breu:debut', 1, ['BIG NAME.', 'See Breu land behind the letters.'], ['NOME DE PESO.', 'Veja o Breu pousar atrás das letras.'], { icon: 'text' }),
  goal('dragons', 'roadblock', 'breu:block', 1, ['ROAD CLOSED.', 'Find Breu standing in your way.'], ['ESTRADA FECHADA.', 'Dê de cara com o Breu no meio da estrada.'], { icon: 'horn' }),
  goal('dragons', 'side', 'brasa:side', 1, ['SAME HURRY.', 'Keep up with a red dragon.'], ['MESMA PRESSA.', 'Acompanhe um dragão vermelho.'], { icon: 'boost' }),
  goal('dragons', 'freed', 'freed', 1, ['WRONG ADDRESS.', 'Free a caged dragon.'], ['ENDEREÇO ERRADO.', 'Solte um dragão preso.'], { icon: 'lock' }),
  goal('dragons', 'freedAll', 'freed', 11, ['OPEN HOUSE.', 'Free every caged dragon.'], ['PORTAS ABERTAS.', 'Solte todos os dragões presos.'], { icon: 'lock' }),
  goal('dragons', 'sunk', 'sunk', 1, ['MAN OVERBOARD.', 'Sink a hunters’ ship.'], ['HOMEM AO MAR.', 'Afunde um navio dos caçadores.'], { icon: 'wave' }),
  goal('dragons', 'sunk10', 'sunk', 10, ['NO REFUNDS.', 'Sink 10 hunters’ ships.'], ['SEM DEVOLUÇÃO.', 'Afunde 10 navios dos caçadores.'], { icon: 'wave', tell: [5] }),
  goal('dragons', 'netted', 'netted', 1, ['CATCH OF THE DAY.', 'Get caught in a net.'], ['PEIXE DO DIA.', 'Caia numa rede dos caçadores.'], { icon: 'car' }),
  goal('dragons', 'sanctuary', 'at:sanctuary', 1, ['MIND THE TEETH.', 'Sail into the sanctuary.'], ['CUIDADO COM O DENTE.', 'Entre navegando no santuário.'], { icon: 'pin' }),
  goal('dragons', 'giant', 'abrolhos:rise', 1, ['DO NOT DISTURB.', 'Honk on the forehead of the sanctuary giant.'], ['NÃO PERTURBE.', 'Buzine na testa do gigante do santuário.'], { icon: 'horn' }),
  goal('dragons', 'lair', 'lair', 1, ['SAY AAH.', 'Park inside the mouth of the skull.'], ['DIGA AAA.', 'Pare dentro da boca da caveira.'], { icon: 'pin' }),
  goal('dragons', 'slide', 'slide', 1, ['EMERGENCY EXIT.', 'Ride the whole ice slide down from the skull.'], ['SAÍDA DE EMERGÊNCIA.', 'Desça o escorregador de gelo da caveira até o fim.'], { icon: 'snow' }),
  goal('dragons', 'nest', 'breu:nest', 1, ['LIGHT SLEEPER.', 'Find Breu asleep in the nest.'], ['SONO LEVE.', 'Ache o Breu dormindo no ninho.'], { icon: 'skull' }),
  goal('dragons', 'wake', 'breu:wake', 1, ['NOT A MORNING DRAGON.', 'Wake Breu in the nest.'], ['ACORDOU DE MAU HUMOR.', 'Acorde o Breu no ninho.'], { icon: 'horn' }),
  goal('dragons', 'prey', 'breu:prey', 1, ['TAKEAWAY.', 'See Breu fly off with a goat.'], ['PRA VIAGEM.', 'Veja o Breu sair voando com uma cabra.'], { icon: 'paw' }),
  goal('dragons', 'bout', 'marulho:bite', 1, ['RINGSIDE.', 'Watch two giants fight at sea.'], ['PRIMEIRA FILA.', 'Veja dois gigantes brigando no mar.'], { icon: 'flag' }),

  goal('secrets', 'blink', 'ilheu:eye', 1, ['THE ISLAND BLINKED.', 'An island looked at you.'], ['A ILHA PISCOU.', 'Uma ilha olhou para você.'], { hidden: true, icon: 'question' }),
  goal('secrets', 'sneaker', 'sneakers', 1, ['THESE ARE MY YEEZYS.', 'You found a sneaker on the ground.'], ['ESSES SÃO MEUS YEEZYS.', 'Você achou um tênis no chão.'], { hidden: true, icon: 'sneaker' }),
  goal('secrets', 'sneakers', 'sneakers', 2, ['THE PAIR.', 'You found the other foot too.'], ['O PAR.', 'Você achou o outro pé também.'], { hidden: true, icon: 'sneaker' }),
  goal('secrets', 'capybara', 'capybara', 1, ['THE LANDLORD.', 'You stopped next to a capybara.'], ['A DONA DO TERRENO.', 'Você parou do lado de uma capivara.'], { hidden: true, icon: 'paw' }),
  goal('secrets', 'animals', 'animals', 6, ['MORNING, EVERYONE.', 'You met six kinds of animal.'], ['BOM DIA, BICHARADA.', 'Você conheceu seis tipos de bicho.'], { hidden: true, icon: 'paw' }),
  goal('secrets', 'greet', 'greet', 3, ['GOOD MANNERS.', 'You honked at three people up close.'], ['EDUCAÇÃO.', 'Você buzinou para três pessoas de perto.'], { hidden: true, icon: 'horn' }),
  goal('secrets', 'still', 'still', 90, ['TAKING IT IN.', 'You stood still for a minute and a half.'], ['PAISAGEM.', 'Você ficou parado por um minuto e meio.'], { hidden: true, unit: 's', icon: 'pause' }),
  goal('secrets', 'all', 'done', 81, ['THAT IS ALL.', 'Everything else is done.'], ['ERA SÓ ISSO.', 'Todas as outras estão feitas.'], { hidden: true, icon: 'trophy' })
]

export const byId = new Map(goals.map((item) => [item.id, item]))
export const groupOf = new Map(groups.map((item) => [item.id, item]))
