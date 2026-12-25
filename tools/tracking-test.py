"""CPU-only control, scorer and transport tests, no model initialization."""
from tracking import pursue, rank, kinematics
from bridge import decode, ORDER
import math
import unittest
import numpy as np


def path(v, a=0, bias=0):
    return np.array([[v*t+.5*a*t*t, bias*t, 0] for t in (i/5 for i in range(1,21))])


class Controller(unittest.TestCase):
    def test_constant_speed_and_gain(self):
        for a in (0,-1.,-1.5):
            out = pursue(path(8,a),8,2.95)
            actual = out['throttle']*4.3-out['brake']*9.5-.13-.00115*64
            self.assertAlmostEqual(actual,.76*a)
            self.assertEqual(out['steer'],0)
        self.assertEqual(pursue(path(0),0,2.764)['throttle'],0)
        self.assertEqual(pursue(path(0),8,2.764)['brake'],1)

    def test_short_and_interpolated(self):
        self.assertEqual(pursue(np.tile([.14,.24,0],(20,1)),4,2.95)['steer'],0)
        for v in (0,7,23):
            length=min(12,3.5+.5*v)
            for y in (-1,1):
                result=pursue(path(9,bias=y),v,2.764)
                expected=-math.atan2(2*2.764*y,math.hypot(9,y)*length)/.57
                self.assertAlmostEqual(result['steer'],expected)

    def test_stopped_lateral_and_transition(self):
        for dx in [-.002, -.000002, 0., .000002, .002]:
            s = path(0)
            s[2] = [dx, .028194, 0]
            self.assertEqual(pursue(s,0,2.95)['throttle'],0.)
            if dx>0:
                self.assertGreater(pursue(s,0,2.95,tracker='arc-ddc-v1')['throttle'],.066)
        values = [pursue(path(i/10000.),0,2.95)['throttle'] for i in range(1200)]
        self.assertTrue(all(0 <= b-a < .0002 for a,b in zip(values,values[1:])))
        self.assertEqual(pursue(path(.1),0,2.95),pursue(path(.1),0,2.95,tracker='arc-ddc-v1'))
        self.assertRaises(ValueError,pursue,path(.1),0,2.95,tracker='missing')

    def test_direction(self):
        p=np.array([[1.,1,1,1,1,.1],[1.,1,.8,1,1,.99]])
        self.assertEqual(rank(p,False).argmax(),0)
        self.assertEqual(rank(p,True).argmax(),1)
        with self.assertRaises(ValueError): rank(p[:,:5],True)

    def test_steering_transport(self):
        packet=dict(protocol='tani.observation/1',tick=0,t_us=0,navigation={'command':'right'},
                    cameras=[dict(name=k,width=960,height=512,jpeg='data:image/jpeg;base64,/9j/2Q==') for k in ORDER],
                    ego=dict(vx=6.,vy=0.,ax=-9.67,ay=-.9,yaw_rate=-.15,wheelbase_m=2.764))
        self.assertEqual(kinematics(decode(packet)['ego'])[2:6],[-9.67,-.9,-1.5,0.])
        packet['ego']['tire_steering_angle']=-.069
        self.assertEqual(kinematics(decode(packet)['ego'])[2:6],[-3.5,-.9,-1.5,-.069])
        packet['ego']['ax']=4.
        self.assertEqual(kinematics(decode(packet)['ego'])[2],2.5)
        packet['ego']['tire_steering_angle']=float('nan')
        with self.assertRaises(ValueError): decode(packet)


if __name__=='__main__':unittest.main()

