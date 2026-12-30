// The rules for the operation center as data: what the law asks, where the center does it, what it writes down.
// One list for the displays, the documents and the tests (tests/ops.test.mjs runs a check for every row; see ops-proof.js).
// All duties are written in own words. Read on 2026-12-30. This is an engineering reading, not legal advice.
export const sources={
 stvg:{name:'StVG §§ 1d–1l, 7, 9, 12, 17, 18',title:'Road Traffic Act, vehicles with autonomous driving function',url:'https://www.gesetze-im-internet.de/stvg/',note:'with the law of 12 May 2026 (BGBl. 2026 I Nr. 142)'},
 afgbv:{name:'AFGBV §§ 7–16, Annex 1',title:'Ordinance on the operation of autonomous vehicles',url:'https://www.gesetze-im-internet.de/afgbv/'},
 r185:{name:'UN R185',title:'Automated Driving Systems, OJ L 2026/2601 of 3 December 2026',url:'https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=OJ:L_202602601',note:'in force from January 2027; the day was not confirmed when this was written'},
 r158:{name:'UN R158',title:'Reversing motion, awareness of vulnerable road users behind the vehicle, OJ L 184 of 25 May 2021',url:'https://eur-lex.europa.eu/eli/reg/2021/828/oj/eng'},
 fern:{name:'StVFernLV',title:'Ordinance on remote driving, since 1 December 2025',url:'https://www.gesetze-im-internet.de/stvfernlv/',note:'another activity: one remote driver, one vehicle. The operators of this center never steer'}
}
// id, src, clause, duty, where (function of the center), log (field in the record)
const D=(id,src,clause,duty,where,log)=>({id,src,clause,duty,where,log})
export const duties=[
 // ---------------------------------------------------------------- Technical supervision (Technische Aufsicht)
 D('ta-person','stvg','§ 1d (3)','The technical supervision is a natural person who can switch the vehicle off and release manoeuvres','Every request ends at a named operator, never at a program','request.operator'),
 D('ta-skill','afgbv','§ 14 (1) (2)','Technical degree or three years of practice, training by the manufacturer, a yearly practical exam with simulated faults, a valid driving licence, reliable','Record of every operator; without a valid record no seat at a desk','operator.record'),
 D('ta-rooms','afgbv','§ 13 (6)','The holder gives the technical supervision rooms and computers for the task','Hall with desks, backup power and a second data line','center.rooms'),
 D('no-watch','stvg','§ 1e (2) no. 1','The vehicle drives without a person who watches it all the time','Systems act alone; operators answer requests and make rounds','system.auto'),
 D('release','stvg','§ 1e (2) no. 4, § 1f (2) no. 1','When the way is blocked the vehicle proposes manoeuvres and sends its data; the person judges them and releases one only if it is safe','Request "release": up to three proposals with sensor view','release'),
 D('veto','stvg','§ 1e (2) no. 5','The vehicle checks a released manoeuvre again and refuses it when it would endanger people','Veto of the vehicle, also against the operator','release.veto'),
 D('off','stvg','§ 1e (2) no. 8, § 1f (2) no. 2','The person and the passengers can switch the driving function off at any time; the vehicle then goes to the minimal risk state','Button "Switch off" on every desk and the stop button of the passengers','deactivation'),
 D('ask-early','stvg','§ 1e (2) no. 9','The vehicle asks for a release or for switching off early enough','Requests carry the time that is left; without an answer the vehicle stops safely by itself','request.reserve'),
 D('signals','stvg','§ 1f (2) no. 3','The person judges the signals of the vehicle about its own function and starts measures','List of signals with a rule for each one','signal'),
 D('contact','stvg','§ 1f (2) no. 4','In the minimal risk state the person talks to the passengers without delay and starts safety measures','Voice call opens by itself with the highest priority','contact'),
 D('mrc-check','afgbv','§ 14 (3), Annex 1 no. 2','After a stop in the minimal risk state the person finds the cause first and writes it down; only then may the vehicle go on','The vehicle is locked until the cause is written','mrc.cause'),
 D('mrc-danger','afgbv','§ 14 (3)','If the stopped vehicle endangers traffic it is removed at once; the search for the cause follows afterwards','Order "Remove first" sends the recovery team','mrc.removed'),
 D('defect','afgbv','§ 14 (3)','With a defect the vehicle drives only by hand until it is repaired','Defect sends the vehicle to the workshop, not back to service','system.workshop'),
 D('link','stvg','§ 1e (2) no. 10','When the radio link is lost or somebody without permission enters, the vehicle goes to the minimal risk state','Link watch in the vehicle, not in the center','link'),
 D('area','stvg','§ 1e (1) no. 3, (2) no. 7, AFGBV §§ 7–10','Operation only in the approved area; the vehicle knows its border','Missions outside the area are refused; the border is a limit of the ODD','area'),
 D('no-steer','fern','whole ordinance','Remote driving is another activity with its own licence and one vehicle for one person','There is no steering wheel in the center; commands are goals and releases, never steering','command.kind'),
 // ---------------------------------------------------------------- holder
 D('daily','afgbv','§ 13 (1)','Before the operation of a day: test drive, then brakes, steering, lights, tyres, chassis, safety electronics and sensors, mechanical safety','Check lane in the hall; no service without a signed check of this day','check.daily'),
 D('ninety','afgbv','§ 13 (1)','Full inspection every 90 days','Counter for every vehicle, the plan sends it to the workshop in time','check.ninety'),
 D('signed','afgbv','§ 13','The report of a check is signed and kept for six months','Name, time and result in the record','check.signed'),
 D('store','stvg','§ 1g (1) (2)','Store 13 kinds of data at interventions, conflicts, unplanned evasive moves and faults','Data recorder with the 13 fields','record.data'),
 D('store-give','stvg','§ 1g (3)–(7)','The authority gets the data on request; injured people can ask for the part about their accident','Export of a case with only the needed fields','case.export'),
 // ---------------------------------------------------------------- UN R185: vehicle and driving task
 D('careful','r185','5.1, 5.2','At least as safe as a competent and careful human driver, free of unreasonable risk','Every contact is replayed with the model of a careful driver','case.careful'),
 D('ddt','r185','2.5, 2.3.1, Annex 3 note 4','The vehicle does the whole driving task; help from outside covers strategy and, in special situations, tactics','Commands are checked: goals, releases and stops only','command.level'),
 D('collision','r185','6.1.3.3','After a collision the vehicle stops and goes on only when its safe state is proven and the law allows it','Lock after a contact until the incident team opens it','case.lock'),
 D('fault','r185','6.1.4.2, 6.1.4.3','The system finds its faults and stops safely or drives in a reduced way','Fault model with two answers: reduced or stop','system.fault'),
 D('termination','r185','6.1.4.4','One or many vehicles can be switched off from outside, with a safe stop, and stay off until this is taken back','Order "Ground the version": all vehicles with one software version','termination'),
 D('odd','r185','6.1.5','The system knows its operating conditions and stops at a safe, legal place when they end','Weather, light and area limits; a parking space is the first choice','odd'),
 D('officer','r185','6.1.2.5, 6.1.2.11','React to emergency vehicles and to the signs of police officers','Own scenarios; signs that are not understood become a request','officer'),
 D('stop-wish','r185','6.2.3.1, 6.1.2.10','Passengers can ask for a stop and get a safe one','Stop button in the taxi','stopwish'),
 D('inform','r185','6.2.1.2, 6.2.3.2','Passengers get safety information and hear when the vehicle goes to a safe stop','Voice and display in the taxi, text is stored','inform'),
 D('belts','r185','6.2.3.3','React when a passenger is not belted or not seated','The taxi starts only with closed doors and belts','belts'),
 // ---------------------------------------------------------------- UN R185: recorder
 D('dssad','r185','6.3.1, Annex 8 no. 5.2','Time stamps of activation, deactivation, end of operating conditions, start and end of the safe stop, emergency manoeuvre, collision, failure, stop wish, remote intervention','Event list of every system with place (5 decimals) and time (1 s)','record.stamps'),
 D('dssad-series','r185','Annex 8 no. 5.3','Around a collision: pictures from 7 s before to 7 s after, objects 7 s before, demands and motion of the vehicle','Ring buffer of 7 s, closed 7 s after the event','record.series'),
 D('dssad-safe','r185','Annex 8 no. 2.2, 2.3','Protected against change; stays in the vehicle until the upload has worked','Chain of check sums over all entries; upload is confirmed','record.chain'),
 // ---------------------------------------------------------------- UN R185: safety management, reports
 D('sms','r185','7.1, 14.6','Safety management system with roles, risks, audits and numbers; certificate for at most three years','Board of safety numbers, audit dates and the end of the certificate','sms'),
 D('monitor','r185','7.1.8','Watch all vehicles in service, find trends, investigate events, make new scenarios, prove that a remedy works','Weekly review: rates, trends, open remedies, effect of the last release','review'),
 D('notify','r185','7.4.7','A critical event is reported without unreasonable delay','First notice from the incident room','report.first'),
 D('thirty','r185','7.4.8, Annex 4','Report within 30 days for critical and significant events, with the fields of the form','Form is filled from the record; the clock shows the days left','report.short'),
 D('yearly','r185','7.4.9, Annex 5','A summary at least once a year, per hour and per distance','Periodic report from the same counters','report.periodic'),
 D('classes','r185','2.13, Annex 3, Annex 6','Critical: injury that needs treatment, tow-away or important damage, airbag. Significant: outside the operating conditions, no safe stop when needed, rule not met, unreasonable risk. Others go to the summary','Classifier of events with the reason','event.class'),
 D('thirty-seconds','r185','7.4.6','Events count when the system was active or had been active up to 30 s before','Flag in every event','event.active'),
 // ---------------------------------------------------------------- UN R185: change
 D('update','r185','6.3.3, 9.1','Software updates are safe and secure (UN R156); every change of the type goes to the approval authority','Version with number and check sum, notice to the authority before the rollout','release.notice'),
 D('regress','r185','7.3, 8.3','The safety case stays true after a change','No release when one stored scenario gets worse','release.gate'),
 D('cyber','r185','6.3.2, 6.3.4','Protection against attacks (UN R155) and against changes without permission','Signed commands; an unsigned one is refused and becomes an event','command.signed'),
 // ---------------------------------------------------------------- UN R158
 D('rear','r158','15.1, 15.2','While reversing there is a view or a warning for the area from 0.3 m to 3.5 m behind the vehicle over its full width','Rear field of taxi and bot, shown to the operator during a reverse move','rear.field'),
 D('rear-time','r158','16.1.2.1','The rear picture is there 2 s after the start of reversing at the latest','Time from the reverse gear to the first picture is stored','rear.delay'),
 D('rear-detect','r158','15.3, 17.2','A detection system covers 0.2 m to 1.0 m behind the vehicle and warns in two ways','Vehicle stops by itself; signal by light and sound','rear.detect'),
 D('rear-fail','r158','16.1.2, 17.2.5','A system that does not work is easy to recognise','A dead rear camera makes the display black with a text and blocks reversing','rear.fail')
]
// The 13 kinds of data of § 1g (1) StVG in the names of the record
export const thirteen=[
 ['id','Vehicle identification number'],['place','Position, 5 decimals, height'],['use','Number and times of use, activation, deactivation'],['released','Number and times of released manoeuvres'],
 ['health','System monitoring with software version'],['weather','Environment and weather: °C, lux, rain'],['net','Network: delay, bandwidth'],['safety','Active and passive safety systems, state and trigger'],
 ['acc','Acceleration along and across, m/s²'],['speed','Speed, m/s'],['lights','State of the lights'],['power','Supply voltage'],['commands','Commands and information from outside']
]
// Reportable events of UN R185 Annex 3: key, name, kinds of report
export const reportable={
 critical:{name:'Critical occurrence',first:true,short:true,periodic:true,days:30},
 odd:{name:'Operation outside the operating conditions',short:true,periodic:true,days:30},
 nomrc:{name:'No safe stop when it was necessary',short:true,periodic:true,days:30},
 rule:{name:'A requirement on the system was not met',short:true,periodic:true,days:30},
 risk:{name:'Unreasonable risk to safety',short:true,periodic:true,days:30},
 comms:{name:'Communication problem with effect on safety',periodic:true},
 cyber:{name:'Cyber security problem with effect on safety',periodic:true},
 failure:{name:'Failure that limits the driving task',periodic:true},
 service:{name:'Maintenance problem',periodic:true},
 modified:{name:'Change without permission',periodic:true},
 mrc:{name:'Manoeuvre to the minimal risk state',periodic:true},
 emergency:{name:'Emergency manoeuvre',periodic:true},
 remote:{name:'Help from outside for a driving situation',periodic:true}
}
// Limits of liability of the holder, § 12 StVG, with autonomous driving function; new product liability law since 9 December 2026
export const liability={
 people:10e6,things:2e6,extraSeat:6e5,
 rows:[
  ['§ 7 StVG','Holder','Pays for the damage from the operation of the vehicle also without fault; only force majeure frees them'],
  ['§ 12 StVG','Holder','Up to 10 million € for people and 2 million € for things with autonomous driving function'],
  ['§ 17 StVG','Holders among each other','Shares follow the causes of both sides'],
  ['§ 9 StVG, § 254 BGB','Injured person','Own fault reduces the claim'],
  ['§ 828 (2) BGB','Children','Under ten years they are not responsible for accidents with vehicles, unless on purpose'],
  ['§ 1f (2) StVG, § 823 BGB','Technical supervision','Responsible for a breach of the own duties, with fault only. They are not the driver'],
  ['§ 1f (3) StVG, product liability','Manufacturer','A defect of the product; since 9 December 2026 software is a product'],
  ['§ 115 VVG','Insurance of the holder','Injured people can claim from the insurance directly']
 ]
}
export const dutyById=new Map(duties.map(d=>[d.id,d]))
export const disclaimer='First assessment by a simulation for engineering work. It is not legal advice and does not decide who is guilty.'
