"""Experimental simulator tracker. The C1 network, decoding and scores stay unchanged."""
import refe


def support(forward):
    return min(1., max(0., float(forward)/2.))**2


def predict(**packet):
    original = refe.predict(**packet)
    if refe.PROFILE != "reference":
        raise RuntimeError("The conditioned tracker requires reference FP32")
    plan = original["plan"]
    weight = support(plan["trajectory"][5][0])
    plan["tracker"] = "support-2m"
    plan["base_steer"] = original["steer"]
    plan["steering_weight"] = weight
    original["steer"] *= weight
    return original
