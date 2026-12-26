"""List of the pictures (runs inside charge_render.py). Names come from the command line. Coordinates in rig axes (metres)."""
J_ = J; A_ = J['standing_places']['flap_and_station']['position']; HOLD = J['station']['holder']['grip_centre']; SOCK = J['socket']['origin']; DISP = J['station']['display']['centre']
def pose(n): return J['plug']['poses'][n]
SH = {
 'overview':        dict(cam=((.05, 2.00, 1.75), (1.00, .55, .55), 29), flap=0, plug='in_holder', ring=(1, 1, 1)),
 'flap_closed':     dict(cam=((.50, 1.22, .93), (.81, .46, .72), 62), flap=0, plug='in_holder'),
 'flap_open':       dict(cam=((.52, 1.02, .86), (.81, .45, .72), 60), flap=110, plug='in_holder', ring=(1, 1, 1)),
 'plug_hand':       dict(cam=((.70, .98, 1.12), (.81, .60, .72), 46), flap=110, plug='before_insertion_10cm', ring=(1, 1, 1)),
 'plug_inserted':   dict(cam=((.52, 1.10, .96), (.82, .56, .72), 50), flap=110, plug='seated', ring=(.1, 1., .4)),
 'display':         dict(cam=((A_[0]+.02, A_[1]+.03, 1.16), (DISP[0], DISP[1], DISP[2]-.01), 40), flap=0, plug='in_holder', screen=SCREEN),
 'station':         dict(cam=((-.05, .80, 1.30), (1.20, 1.10, .70), 25), flap=0, plug='in_holder', screen=SCREEN),
 'holder':          dict(cam=((.82, .86, .98), (HOLD[0]+.09, HOLD[1]+.06, .84), 85), flap=0, plug='in_holder', screen=SCREEN),
 'wedge':           dict(cam=((.66, .78, .90), (.885, .455, .765), 140), flap=0, plug='in_holder'),
 'parking':         dict(cam=((1.0, 3.6, 2.9), (1.0, .2, .1), 36), flap=0, plug='in_holder'),
}
for n in NAMES:
    d = SH[n]; open_flap(d.get('flap', 0)); place_plug(pose(d['plug'])); STATE['ring'] = d.get('ring', (1, 1, 1)); STATE['screen'] = d.get('screen'); style(); shot(n, *d['cam'])
