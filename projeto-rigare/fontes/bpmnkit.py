"""Pequeno construtor de arquivos BPMN 2.0 com diagrama (DI), sem dependências.

Uso: crie um Model, adicione pools, raias, elementos e fluxos com coordenadas
explícitas e chame model.xml(). O resultado abre no bpmn.io e no Camunda Modeler.
"""
from xml.sax.saxutils import escape

SIZES = {
    "task": (100, 80), "userTask": (100, 80), "serviceTask": (100, 80),
    "sendTask": (100, 80), "receiveTask": (100, 80), "manualTask": (100, 80),
    "startEvent": (36, 36), "endEvent": (36, 36), "boundaryEvent": (36, 36),
    "intermediateCatchEvent": (36, 36), "intermediateThrowEvent": (36, 36),
    "exclusiveGateway": (50, 50), "eventBasedGateway": (50, 50), "parallelGateway": (50, 50),
    "dataObjectReference": (36, 50), "dataStoreReference": (50, 50),
}
EVENTS = {"startEvent", "endEvent", "boundaryEvent", "intermediateCatchEvent", "intermediateThrowEvent"}
GATEWAYS = {"exclusiveGateway", "eventBasedGateway", "parallelGateway"}


def esc(s):
    return escape(s or "", {'"': "&quot;"})


class El:
    def __init__(self, id, type, name, x, y, w, h, scope, lane=None, **kw):
        self.id, self.type, self.name = id, type, name
        self.x, self.y, self.w, self.h = x, y, w, h
        self.scope, self.lane = scope, lane
        self.kw = kw
        self.incoming, self.outgoing = [], []
        self.data_in, self.data_out = [], []  # (assoc_id, ref_id)
        self.children = []  # for subprocesses

    # anchor points
    @property
    def cx(self): return self.x + self.w / 2
    @property
    def cy(self): return self.y + self.h / 2
    def top(self, dx=0): return (self.cx + dx, self.y)
    def bottom(self, dx=0): return (self.cx + dx, self.y + self.h)
    def left(self, dy=0): return (self.x, self.cy + dy)
    def right(self, dy=0): return (self.x + self.w, self.cy + dy)


class Model:
    def __init__(self, def_id="Definitions_1"):
        self.def_id = def_id
        self.participants = []  # dicts
        self.processes = {}     # proc_id -> dict(lanes=[], elements=[], flows=[], artifacts=[])
        self.els = {}
        self.flows = []         # sequence flows
        self.msgflows = []
        self.assocs = []        # (id, src, tgt, wps, scope)
        self.data_edges = []    # (id, wps)
        self.errors = {}        # error_id -> name
        self.datastores = {}    # store_id -> name
        self.collab_artifacts = []
        self.labels = {}        # el/flow id -> (x,y,w,h)

    # ---------- containers
    def pool(self, id, name, x, y, w, h, process=None):
        self.participants.append(dict(id=id, name=name, x=x, y=y, w=w, h=h, process=process))
        if process:
            self.processes[process] = dict(lanes=[], top=[], artifacts=[], dataobjects=[])
        return id

    def lane(self, process, id, name, x, y, w, h):
        lane = dict(id=id, name=name, x=x, y=y, w=w, h=h, refs=[])
        self.processes[process]["lanes"].append(lane)
        return lane

    # ---------- elements
    def _add(self, id, type, name, cx, cy, scope, lane=None, w=None, h=None, label=None, **kw):
        dw, dh = SIZES.get(type, (100, 80))
        w, h = w or dw, h or dh
        e = El(id, type, name, cx - w / 2, cy - h / 2, w, h, scope, lane, **kw)
        self.els[id] = e
        if scope in self.processes:
            self.processes[scope]["top"].append(e)
            if lane is not None and type not in ("dataObjectReference", "dataStoreReference"):
                lane["refs"].append(id)
        else:
            self.els[scope].children.append(e)
        if label:
            self.labels[id] = label
        return e

    def task(self, id, name, cx, cy, scope, lane=None, type="task", **kw):
        return self._add(id, type, name, cx, cy, scope, lane, **kw)

    def event(self, id, name, cx, cy, scope, lane=None, type="startEvent", defn=None, label=None, **kw):
        return self._add(id, type, name, cx, cy, scope, lane, label=label, defn=defn, **kw)

    def boundary(self, id, name, cx, cy, attached, defn, scope, lane=None, cancel=True, label=None, error=None):
        e = self._add(id, "boundaryEvent", name, cx, cy, scope, lane, label=label, defn=defn,
                      attached=attached, cancel=cancel, error=error)
        return e

    def gateway(self, id, name, cx, cy, scope, lane=None, type="exclusiveGateway", label=None, **kw):
        return self._add(id, type, name, cx, cy, scope, lane, label=label, **kw)

    def subprocess(self, id, name, x, y, w, h, scope, lane=None):
        e = El(id, "subProcess", name, x, y, w, h, scope, lane)
        self.els[id] = e
        self.processes[scope]["top"].append(e)
        if lane is not None:
            lane["refs"].append(id)
        return e

    def dataobject(self, id, name, cx, cy, scope, label=None):
        e = self._add(id, "dataObjectReference", name, cx, cy, scope, None, label=label)
        return e

    def datastore(self, id, name, cx, cy, scope, store_id, label=None):
        self.datastores.setdefault(store_id, name)
        return self._add(id, "dataStoreReference", name, cx, cy, scope, None, label=label, store=store_id)

    def error(self, id, name):
        self.errors[id] = name
        return id

    # ---------- connections
    def seq(self, id, src, tgt, wps, name=None, label=None, cond=False, default=False):
        s, t = self.els[src], self.els[tgt]
        s.outgoing.append(id)
        t.incoming.append(id)
        self.flows.append(dict(id=id, src=src, tgt=tgt, name=name, wps=wps, cond=cond))
        if default:
            s.kw["default"] = id
        if label:
            self.labels[id] = label

    def msg(self, id, src, tgt, wps, name=None, label=None):
        self.msgflows.append(dict(id=id, src=src, tgt=tgt, name=name, wps=wps))
        if label:
            self.labels[id] = label

    def annotation(self, id, text, x, y, w, h, scope=None):
        a = dict(id=id, text=text, x=x, y=y, w=w, h=h)
        if scope:
            self.processes[scope]["artifacts"].append(a)
        else:
            self.collab_artifacts.append(a)
        return a

    def associate(self, id, src, tgt, wps, scope=None):
        self.assocs.append(dict(id=id, src=src, tgt=tgt, wps=wps, scope=scope))

    def data_out(self, id, activity, dataref, wps):
        self.els[activity].data_out.append((id, dataref))
        self.data_edges.append((id, wps))

    def data_in(self, id, activity, dataref, wps):
        self.els[activity].data_in.append((id, dataref))
        self.data_edges.append((id, wps))

    # ---------- serialization
    def _node_xml(self, e, ind):
        p = " " * ind
        attrs = f'id="{e.id}"'
        if e.name:
            attrs += f' name="{esc(e.name)}"'
        t = e.type
        if t == "boundaryEvent":
            attrs += f' attachedToRef="{e.kw["attached"]}"'
            if not e.kw.get("cancel", True):
                attrs += ' cancelActivity="false"'
        if t == "dataObjectReference":
            return [f'{p}<bpmn:dataObjectReference {attrs} dataObjectRef="DO_{e.id}" />',
                    f'{p}<bpmn:dataObject id="DO_{e.id}" />']
        if t == "dataStoreReference":
            return [f'{p}<bpmn:dataStoreReference {attrs} dataStoreRef="{e.kw["store"]}" />']
        if t == "subProcess":
            out = [f'{p}<bpmn:subProcess {attrs}>']
        else:
            if e.kw.get("default"):
                attrs += f' default="{e.kw["default"]}"'
            out = [f'{p}<bpmn:{t} {attrs}>']
        for f in e.incoming:
            out.append(f'{p}  <bpmn:incoming>{f}</bpmn:incoming>')
        for f in e.outgoing:
            out.append(f'{p}  <bpmn:outgoing>{f}</bpmn:outgoing>')
        for aid, ref in e.data_in:
            out.append(f'{p}  <bpmn:dataInputAssociation id="{aid}"><bpmn:sourceRef>{ref}</bpmn:sourceRef></bpmn:dataInputAssociation>')
        for aid, ref in e.data_out:
            out.append(f'{p}  <bpmn:dataOutputAssociation id="{aid}"><bpmn:targetRef>{ref}</bpmn:targetRef></bpmn:dataOutputAssociation>')
        if e.kw.get("loop"):
            out.append(f'{p}  <bpmn:standardLoopCharacteristics />')
        d = e.kw.get("defn")
        if d == "message":
            out.append(f'{p}  <bpmn:messageEventDefinition id="MED_{e.id}" />')
        elif d == "timer":
            out.append(f'{p}  <bpmn:timerEventDefinition id="TED_{e.id}" />')
        elif d == "error":
            ref = e.kw.get("error")
            r = f' errorRef="{ref}"' if ref else ""
            out.append(f'{p}  <bpmn:errorEventDefinition id="EED_{e.id}"{r} />')
        elif d == "terminate":
            out.append(f'{p}  <bpmn:terminateEventDefinition id="XED_{e.id}" />')
        if t == "subProcess":
            out += self._scope_xml(e.children, e.id, ind + 2)
            out += self._artifacts_xml([a for a in self.assocs if a["scope"] == e.id], [], ind + 2)
            out.append(f'{p}</bpmn:subProcess>')
        else:
            out.append(f'{p}</bpmn:{t}>')
        return out

    def _scope_xml(self, elements, scope_id, ind):
        out = []
        for e in elements:
            out += self._node_xml(e, ind)
        ids = {e.id for e in elements}
        p = " " * ind
        for f in self.flows:
            if f["src"] in ids:
                attrs = f'id="{f["id"]}" sourceRef="{f["src"]}" targetRef="{f["tgt"]}"'
                if f["name"]:
                    attrs += f' name="{esc(f["name"])}"'
                if f["cond"]:
                    out.append(f'{p}<bpmn:sequenceFlow {attrs}>')
                    out.append(f'{p}  <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">{esc(f["name"])}</bpmn:conditionExpression>')
                    out.append(f'{p}</bpmn:sequenceFlow>')
                else:
                    out.append(f'{p}<bpmn:sequenceFlow {attrs} />')
        return out

    def _artifacts_xml(self, assocs, annots, ind):
        p = " " * ind
        out = []
        for a in annots:
            out.append(f'{p}<bpmn:textAnnotation id="{a["id"]}">')
            out.append(f'{p}  <bpmn:text>{esc(a["text"])}</bpmn:text>')
            out.append(f'{p}</bpmn:textAnnotation>')
        for a in assocs:
            out.append(f'{p}<bpmn:association id="{a["id"]}" associationDirection="None" sourceRef="{a["src"]}" targetRef="{a["tgt"]}" />')
        return out

    def xml(self):
        L = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" '
             'xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" '
             'xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" '
             'xmlns:di="http://www.omg.org/spec/DD/20100524/DI" '
             'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
             f'id="{self.def_id}" targetNamespace="http://bpmn.io/schema/bpmn">']
        L.append('  <bpmn:collaboration id="Collaboration_1">')
        for pt in self.participants:
            pr = f' processRef="{pt["process"]}"' if pt["process"] else ""
            L.append(f'    <bpmn:participant id="{pt["id"]}" name="{esc(pt["name"])}"{pr} />')
        for m in self.msgflows:
            n = f' name="{esc(m["name"])}"' if m["name"] else ""
            L.append(f'    <bpmn:messageFlow id="{m["id"]}"{n} sourceRef="{m["src"]}" targetRef="{m["tgt"]}" />')
        L += self._artifacts_xml([a for a in self.assocs if a["scope"] is None], self.collab_artifacts, 4)
        L.append('  </bpmn:collaboration>')
        for pid, pr in self.processes.items():
            L.append(f'  <bpmn:process id="{pid}" isExecutable="false">')
            if pr["lanes"]:
                L.append(f'    <bpmn:laneSet id="LaneSet_{pid}">')
                for ln in pr["lanes"]:
                    L.append(f'      <bpmn:lane id="{ln["id"]}" name="{esc(ln["name"])}">')
                    for r in ln["refs"]:
                        L.append(f'        <bpmn:flowNodeRef>{r}</bpmn:flowNodeRef>')
                    L.append('      </bpmn:lane>')
                L.append('    </bpmn:laneSet>')
            L += self._scope_xml(pr["top"], pid, 4)
            L += self._artifacts_xml([a for a in self.assocs if a["scope"] == pid], pr["artifacts"], 4)
            L.append('  </bpmn:process>')
        for eid, name in self.errors.items():
            L.append(f'  <bpmn:error id="{eid}" name="{esc(name)}" errorCode="{eid}" />')
        for sid, name in self.datastores.items():
            L.append(f'  <bpmn:dataStore id="{sid}" name="{esc(name)}" />')
        # ---------- DI
        L.append('  <bpmndi:BPMNDiagram id="BPMNDiagram_1">')
        L.append('    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Collaboration_1">')

        def shape(id, x, y, w, h, extra=""):
            L.append(f'      <bpmndi:BPMNShape id="{id}_di" bpmnElement="{id}"{extra}>')
            L.append(f'        <dc:Bounds x="{x:.0f}" y="{y:.0f}" width="{w:.0f}" height="{h:.0f}" />')
            if id in self.labels:
                lx, ly, lw, lh = self.labels[id]
                L.append(f'        <bpmndi:BPMNLabel><dc:Bounds x="{lx:.0f}" y="{ly:.0f}" width="{lw:.0f}" height="{lh:.0f}" /></bpmndi:BPMNLabel>')
            L.append('      </bpmndi:BPMNShape>')

        def edge(id, wps):
            L.append(f'      <bpmndi:BPMNEdge id="{id}_di" bpmnElement="{id}">')
            for (x, y) in wps:
                L.append(f'        <di:waypoint x="{x:.0f}" y="{y:.0f}" />')
            if id in self.labels:
                lx, ly, lw, lh = self.labels[id]
                L.append(f'        <bpmndi:BPMNLabel><dc:Bounds x="{lx:.0f}" y="{ly:.0f}" width="{lw:.0f}" height="{lh:.0f}" /></bpmndi:BPMNLabel>')
            L.append('      </bpmndi:BPMNEdge>')

        for pt in self.participants:
            shape(pt["id"], pt["x"], pt["y"], pt["w"], pt["h"], ' isHorizontal="true"')
            if pt["process"]:
                for ln in self.processes[pt["process"]]["lanes"]:
                    shape(ln["id"], ln["x"], ln["y"], ln["w"], ln["h"], ' isHorizontal="true"')

        def emit(elements):
            for e in elements:
                if e.type == "subProcess":
                    shape(e.id, e.x, e.y, e.w, e.h, ' isExpanded="true"')
                    emit([c for c in e.children if c.type != "boundaryEvent"])
                    emit([c for c in e.children if c.type == "boundaryEvent"])
                else:
                    shape(e.id, e.x, e.y, e.w, e.h)

        for pr in self.processes.values():
            emit([e for e in pr["top"] if e.type != "boundaryEvent"])
            emit([e for e in pr["top"] if e.type == "boundaryEvent"])
            for a in pr["artifacts"]:
                shape(a["id"], a["x"], a["y"], a["w"], a["h"])
        for a in self.collab_artifacts:
            shape(a["id"], a["x"], a["y"], a["w"], a["h"])
        for f in self.flows:
            edge(f["id"], f["wps"])
        for m in self.msgflows:
            edge(m["id"], m["wps"])
        for a in self.assocs:
            edge(a["id"], a["wps"])
        for aid, wps in self.data_edges:
            edge(aid, wps)
        L.append('    </bpmndi:BPMNPlane>')
        L.append('  </bpmndi:BPMNDiagram>')
        L.append('</bpmn:definitions>')
        return "\n".join(L) + "\n"
