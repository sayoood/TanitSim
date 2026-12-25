"""Regression checks for the calibrated Q4 camera experiment. Uses no GPU."""
import json
import subprocess
import unittest
from pathlib import Path
import numpy as np
from edge80 import Rays, assist
from curve80 import fit
from ruts80 import Tracks


def camera():
    js = """import {calibrate} from './src/data.js'
    import {calibratedRig} from './src/calibrated.js'
    console.log(JSON.stringify(calibrate(calibratedRig()[0])))"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',js],
                                             cwd=Path(__file__).resolve().parents[1]))


class Camera(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = camera()
        cls.r = Rays(cls.c)

    def test_bad_calibration(self):
        for m in ([], np.eye(4), np.full((4,4),np.inf)):
            with self.assertRaises(ValueError):
                Rays(dict(self.c,opticalFromRightUpForward=m))
        with self.assertRaises(ValueError):
            Rays(dict(self.c,name='CAM_L0'))

    def test_blank(self):
        self.assertIsNone(self.r.read(np.zeros((512,960,3),np.uint8)))
        for data in [np.ones((512,960,3)), np.zeros((960,512,3),np.uint8)]:
            with self.assertRaises(ValueError):
                self.r.read(data)

    def test_synthetic_ground(self):
        # Render the road boundary with the simulator's independent JS projector.
        js = """import {pixel,cameraTransform} from './src/projection.js'
        const c=JSON.parse(process.argv[1]), T=cameraTransform({x:0,z:0,h:0},c)
        console.log(JSON.stringify([[1.25,-.04],[1.68,0],[2.25,.07]].map(([b,m])=>
        [b,m,Array.from({length:801},(_,i)=>{let x=4+.01*i
        return pixel(c,T(b+(x-7.5)*m,0,-x))}).reverse()])))"""
        rows=json.loads(subprocess.check_output(['node','--input-type=module','-e',js,json.dumps(self.c)],
                                              cwd=Path(__file__).resolve().parents[1]))
        for y,s,p in rows:
            u,v=np.asarray(p).T
            line=np.interp(np.arange(512)+.5,v,u)
            a=np.where(np.arange(960)+.5>=line[:,None],160,75)
            image=np.repeat(a[:,:,None],3,axis=2).astype(np.uint8)
            e=self.r.read(image)
            self.assertAlmostEqual(e['offset'],y,delta=.045)
            self.assertAlmostEqual(e['slope'],s,delta=.01)
            self.assertIsNone(self.r.read(255-image))

    def test_paired_ruts(self):
        r=Tracks(self.c)
        # A uniformly bright surface, or a single rut, cannot support this fit.
        blank=np.full((512,960,3),200,np.uint8)
        self.assertIsNone(r.read(blank))
        for index,y in enumerate([-.55,.95]):
            j=(abs(r.y-y)<.15)
            blank[r.row[:25,j],r.col[:25,j]]=155
            e=r.read(blank)
            if not index:
                self.assertIsNone(e)
        self.assertAlmostEqual(e['offset'],1.70,delta=.1)
        self.assertLess(abs(e['slope']),.05)
        self.assertEqual(e['source'],'paired-ruts')
        self.assertIsNone(r.read(blank//2))

    def test_midpoint(self):
        old=Tracks(self.c)
        mid=Tracks(self.c,centred=True)
        ego=dict(vx=6.,wheelbase_m=2.764,tire_steering_angle=0.)
        image=np.full((512,960,3),200,np.uint8)
        for y in [-.79,.79]:
            j=abs(old.y-y)<.15
            image[old.row[:25,j],old.col[:25,j]]=155
        a,b=old.read(image),mid.read(image)
        self.assertAlmostEqual(b['offset']-a['offset'],.18,places=10)
        self.assertEqual(a['support'],b['support'])
        self.assertLess(assist(a,0.,ego),0.)
        self.assertEqual(assist(b,0.,ego),0.)

    def test_guard(self):
        ego=dict(vx=6.,wheelbase_m=2.764,tire_steering_angle=0.)
        e=dict(votes=.5,support=25,offset=1.86,slope=.04)
        self.assertGreater(assist(e,-.4,ego),0)
        self.assertLess(assist(dict(e,offset=1.4),.4,ego),0)
        for k,bad in [('support',16),('offset',.83955),('slope',.23),('votes',.399),('offset',2.85)]:
            for v in [bad,float('nan')]:
                self.assertEqual(assist(dict(e,**{k:v}),.37,ego),.37)
        self.assertEqual(assist(None,.2,ego),.2)
        self.assertLess(assist(e,.4,dict(ego,vx=16)),.004)
        self.assertEqual(fit([[0,0,0]],4.,2.764,-.1),-.1)
        self.assertEqual(fit([[9,0,0]],4.,2.764,-.1),0.)

if __name__=='__main__':
    unittest.main()
