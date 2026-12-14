import { Instance, Entities } from "cs_script/point_script";

const TICKRATE        = 0.10;
const TARGET_DISTANCE = 5000;
const RETARGET_TIME   = 5.0;

let self    = null;
let target  = null;
let tf      = null;
let ts      = null;
let ttime   = 0.0; 
let ticking = false;

function GetDistance(v1, v2) {
    const dx = v1.x - v2.x;
    const dy = v1.y - v2.y;
    const dz = v1.z - v2.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function GetTargetYaw(startPos, targetPos) {
    const dx = startPos.x - targetPos.x;
    const dy = startPos.y - targetPos.y;
    return Math.atan2(dy, dx) * (180 / Math.PI);
}

function SetThruster() {
    if (!self || !self.IsValid())
        return;

    const name = self.GetEntityName();
    
    if (name === 'co_golem_physbox') {
        tf = Entities.FindByName('co_golem_thruster_forward')[0];
        ts = Entities.FindByName('co_golem_thruster_side')[0];
    } else if (name === 'co_pepe_physbox') {
        tf = Entities.FindByName('co_pepe_thruster_forward')[0];
        ts = Entities.FindByName('co_pepe_thruster_side')[0];
    } else if (name === 'co_Flandre_physbox') {
        tf = Entities.FindByName('co_Flandre_thruster_forward')[0];
        ts = Entities.FindByName('co_Flandre_thruster_side')[0];
    }
    
    if (!tf || !tf.IsValid() || !ts || !ts.IsValid()) {
        tf = null;
        ts = null;
    }
}

function SearchTarget() {
    if (!self || !self.IsValid())
        return;

    ttime = 0.0;
    target = null;
    const candidates = [];
    const selfOrigin = self.GetAbsOrigin();
    
    const controllers = Instance.GetAllPlayerControllers();
    for (const ctrl of controllers) {
        if (!ctrl.IsConnected())
            continue;

        const pawn = ctrl.GetPlayerPawn();
        if (!pawn || !pawn.IsValid())
            continue;

        if (pawn.GetTeamNumber() === 3 && pawn.IsAlive()) {
            const dist = GetDistance(selfOrigin, pawn.GetAbsOrigin());
            if (dist <= TARGET_DISTANCE) {
                candidates.push(pawn);
            }
        }
    }
    
    if (candidates.length > 0) {
        const idx = Math.floor(Math.random() * candidates.length);
        target = candidates[idx];
    }
}

function Tick() {
    if (!ticking)
        return;

    if (!self || !self.IsValid()) {
        ticking = false;
        return;
    }
    
    Instance.SetNextThink(Instance.GetGameTime() + TICKRATE);
    
    if (!target || !target.IsValid() || !target.IsAlive() || target.GetTeamNumber() !== 3 || ttime >= RETARGET_TIME) {
        SearchTarget();
        if (!target || !target.IsValid()) {
            if (tf && tf.IsValid()) tf.FireInput({ input: 'Deactivate', delay: 0.0 });
            if (ts && ts.IsValid()) ts.FireInput({ input: 'Deactivate', delay: 0.0 });
            return;
        }
    }
    
    ttime += TICKRATE;
    
    if (tf && tf.IsValid()) tf.FireInput({ input: 'Deactivate', delay: 0.0 });
    if (ts && ts.IsValid()) ts.FireInput({ input: 'Deactivate', delay: 0.0 });
    
    const selfOrigin = self.GetAbsOrigin();
    const targetOrigin = target.GetAbsOrigin();
    const selfYaw = self.GetAbsAngles().yaw;
    const targetYaw = GetTargetYaw(selfOrigin, targetOrigin);
    
    const ang = (selfYaw - targetYaw + 360) % 360;
    
    if (ts && ts.IsValid()) {
        if (ang >= 180) {
            ts.Teleport({ angles: { pitch: 0, yaw: 270, roll: 0 } });
        } else {
            ts.Teleport({ angles: { pitch: 0, yaw: 90, roll: 0 } });
        }
    }

    if (tf && tf.IsValid()) tf.FireInput({ input: 'Activate', delay: 0.01 });
    if (ts && ts.IsValid()) ts.FireInput({ input: 'Activate', delay: 0.01 });
}

Instance.OnScriptInput("SetThruster", (inputData) => {
    if (inputData.caller && inputData.caller.IsValid()) {
        self = inputData.caller;
        SetThruster();
    }
});

Instance.OnScriptInput("Start", (inputData) => {
    if (inputData.caller && inputData.caller.IsValid()) {
        self = inputData.caller;
        if (!ticking) {
            ticking = true;
            Instance.SetNextThink(Instance.GetGameTime() + TICKRATE);
        }
    }
});

Instance.OnScriptInput("Stop", () => {
    ticking = false;
});

Instance.OnRoundStart(() => {
    ticking = false;
});

Instance.SetThink(Tick);
