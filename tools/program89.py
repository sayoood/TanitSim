# Running order. Start offsets and durations in seconds. A leading @ selects
# a built-in archive. The current render sequences are stored in cuts89.
show=[
('open',0,10,'title','TaniWorld','A driving simulator for autonomy teams'),
('hill',1,8,'wide','One connected world','Explore 197 planned routes through city streets and countryside in one browser world.'),
('flow',0,6,'wide','Three ways to test','Drive a route. Capture the sensor data. Replay the decision that changed the outcome.'),
('hands',0,8,'desk','Take the wheel','This run uses the keyboard. Switch to a gamepad or calibrate a wheel and pedals.'),
('cockpit',.2,8,'wide','The driver’s view','Q4 e-tron exterior   /   A6 cabin   /   Adjustable seat   /   Live rear view'),
('@TaniWorld-motion88',0,16,'band','Watch the horizon','One trajectory, two chassis models. Compare braking pitch and roll through the turn.'),
('wipe',.25,8,'wide','Rain on the glass','Two linked wipers clear the glass. Listen for changes in spray, wind and tyre noise.'),
('navigator.png',0,4,'desk','Plan a drive','Choose a route and driver. Send turn commands to REFe or select the built-in pilot.'),
('map',0,8,'desk','Know the lane','Follow the teal route. Highlighted arrows show which lane to use at the turn.'),
('turn',0,8,'wide','Turn at Market','The built-in route pilot takes the right turn onto Palm Promenade.'),
('circle',0,10,'wide','Find a gap','Approach Orchard Circle with circulating traffic. The pilot controls the car.'),
('traffic.png',0,4,'desk','Vary the traffic','Set the mix of road users, following gaps and behaviour for another run.'),
('@TaniWorld-road87-works',2,8,'wide','A changing work zone','A lane closes ahead. The crew moves behind the barriers.'),
('@TaniWorld-road87-passage',3,10,'wide','Who goes first?','The route pilot gives the oncoming driver space on a single-track road.'),
('@TaniWorld-road87-yield',2,8,'wide','Reverse the priority','Change the starting gap and priority. This time the approaching car waits.'),
('@TaniWorld-road87-play',1,10,'wide','An early cue','A ball rolls into the crossing. A child follows from the pavement.'),
('@TaniWorld-road87-march',4,8,'wide','A crowd enters the road','Twelve people cross in staggered rows while traffic waits.'),
('@TaniWorld-road87-load',.3,6,'wide','A shifting load','A roll breaks loose from the truck and bounces towards the shoulder.'),
('@TaniWorld-road87-bridge',1,6,'wide','Look above the lane','A wheel falls from the bridge. Its trajectory changes on contact.'),
('weather.png',0,4,'desk','Change the conditions','Adjust sun, cloud, fog, precipitation, wind and season.'),
('snow',0,8,'wide','Winter on Stone Lane','Test the forward view with tracks, snow cover and reduced contrast.'),
('night',.2,8,'wide','After dark','Wet pavement carries the reflections of shops, traffic lights and headlamps.'),
('city',.15,8,'wide','3DGS City','394,999 Gaussians reconstruct the roadside. Traffic and lane rules stay live.'),
('rig.png',0,6,'desk','Build a camera rig','Set position, orientation, field of view, resolution, exposure and sample rate.'),
('capture',0,8,'desk','Record as you drive','Pair camera frames with 20 Hz state, route instructions and ground truth as you drive.'),
('rgb',1,12,'maps','One camera, three outputs','The same 5 Hz recording supplies colour, depth and actor IDs.'),
('@TaniWorld-REFe-A6',3,10,'band','Four directions, one clock','Archived REFe C1 input views from the front, left, right and rear cameras.'),
('@REFe-shadow',5,10,'band','Shadow mode','The driver keeps control. Replay shows what REFe predicted and when its answer arrived.'),
('@TaniWorld-assist57-turn',15,12,'band','Close the loop','Compare recorded C1 runs with and without the experimental camera brake.'),
('@TaniWorld-labels61',6,10,'band','What did the system decide?','The assisted Q4 stopped for red and crossed on green. It later missed the required turn.'),
('seek',0,8,'desk','Replay the event','Scrub the timeline, change the viewpoint and inspect speed and braking.'),
('boxes',0,10,'desk','Inspect the saved image','Project ground truth over the original camera frame. The overlay includes occluded actors.'),
('@TaniWorld-labels61',51,10,'band','Export the evidence','Strategic context, tactical intent and operational controls share a timestamp.'),
('palm',0,8,'wide','Repeat the drive','Change the driver, lighting or traffic. Keep the route for the next comparison.'),
('close',0,10,'end','TaniWorld','Drive. Record. Replay.'),
('open',0,4,'credits','TaniWorld','')
]
chapters={0:'Driving simulation',3:'Driver experience',7:'Navigation',11:'Traffic and hazards',19:'Environment',23:'Sensor recording',27:'Model testing',30:'Replay and analysis',33:'TaniWorld'}
def chapter(i):
 return max(j for j in chapters if j<=i)
def offset(i):
 return sum(r[2] for r in show[:i])
if __name__=='__main__':
 for i,name in chapters.items():print(i,offset(i),name)
 print('Duration',offset(len(show)))
