"""Processo 1 (AS-IS): Atendimento a pedido de orçamento na Rigare."""
import sys
from bpmnkit import Model

m = Model("Definitions_P1")
P = "Process_Rigare_AsIs"
X0, W = 160, 2330
m.pool("Participant_Cliente", "Cliente (condomínio, empresa, produtor rural, campo esportivo ou residência)", X0, 40, W, 80)
m.pool("Participant_Rigare", "Rigare Soluções em Irrigação", X0, 170, W, 680, process=P)
LA = m.lane(P, "Lane_Atendimento", "Atendimento", X0 + 30, 170, W - 30, 340)
LB = m.lane(P, "Lane_Tecnica", "Equipe técnica", X0 + 30, 510, W - 30, 340)

MAIN, LOW, TOP = 300, 425, 215

# ---------------- Atendimento: entrada do pedido
s = m.event("Start_Pedido", "Pedido de orçamento recebido", 280, MAIN, P, LA, "startEvent", "message",
            label=(292, 238, 90, 27))
t_anotar = m.task("Task_Anotar", "Anotar dados do pedido", 440, MAIN, P, LA)
d_anot = m.dataobject("Data_Anotacao", "Anotação do pedido", 440, 432, P, label=(395, 462, 90, 14))
m.seq("Flow_1", "Start_Pedido", "Task_Anotar", [s.right(), t_anotar.left()])
m.data_out("DOA_Anotacao", "Task_Anotar", "Data_Anotacao", [t_anotar.bottom(), d_anot.top()])

# ---------------- Equipe técnica: subprocesso de preparação
SB_X, SB_Y, SB_W, SB_H = 550, 550, 910, 260
sub = m.subprocess("Sub_Preparar", "Preparar proposta técnica", SB_X, SB_Y, SB_W, SB_H, P, LB)
BR, MN = 615, 735
S = "Sub_Preparar"
si = m.event("Sub_Start", "Pedido encaminhado", 590, MN, S, None, "startEvent", label=(546, 760, 90, 27))
t_anal = m.task("Task_Analisar", "Analisar necessidade do cliente", 690, MN, S)
g_vis = m.gateway("Gw_Visita", "Visita técnica necessária?", 800, MN, S, label=(756, 765, 90, 27))
t_ag = m.task("Task_Agendar", "Agendar visita técnica", 900, BR, S)
t_lev = m.task("Task_Levantar", "Realizar levantamento da área", 1040, BR, S)
g_vm = m.gateway("Gw_VisitaMerge", None, 1170, MN, S)
t_elab = m.task("Task_Elaborar", "Elaborar projeto e orçamento", 1310, MN, S)
se = m.event("Sub_End", "Proposta técnica pronta", 1410, MN, S, None, "endEvent", label=(1366, 760, 90, 27))
m.seq("Flow_s1", "Sub_Start", "Task_Analisar", [si.right(), t_anal.left()])
m.seq("Flow_s2", "Task_Analisar", "Gw_Visita", [t_anal.right(), g_vis.left()])
m.seq("Flow_s3", "Gw_Visita", "Task_Agendar", [g_vis.top(), (800, BR), t_ag.left()], "sim",
      label=(808, 655, 20, 14), cond=True)
m.seq("Flow_s4", "Gw_Visita", "Gw_VisitaMerge", [g_vis.right(), g_vm.left()], "não",
      label=(832, 716, 22, 14), cond=True)
m.seq("Flow_s5", "Task_Agendar", "Task_Levantar", [t_ag.right(), t_lev.left()])
m.seq("Flow_s6", "Task_Levantar", "Gw_VisitaMerge", [t_lev.right(), (1170, BR), g_vm.top()])
m.seq("Flow_s7", "Gw_VisitaMerge", "Task_Elaborar", [g_vm.right(), t_elab.left()])
m.seq("Flow_s8", "Task_Elaborar", "Sub_End", [t_elab.right(), se.left()])
m.seq("Flow_2", "Task_Anotar", "Sub_Preparar", [t_anotar.right(), (520, MAIN), (520, 680), (SB_X, 680)])

# exceção externa: desistência do cliente durante a preparação
b_des = m.boundary("Boundary_Desistencia", "Desistência do cliente recebida", SB_X + SB_W - 18, SB_Y,
                   "Sub_Preparar", "message", P, LB, label=(1330, 516, 100, 27))
e_des = m.event("End_Desistencia", "Pedido perdido por desistência", 1548, SB_Y, P, LB, "endEvent",
                label=(1504, 575, 90, 27))
m.seq("Flow_3", "Boundary_Desistencia", "End_Desistencia", [(SB_X + SB_W, SB_Y), e_des.left()])

# ---------------- Atendimento: proposta e resposta
g_m1 = m.gateway("Gw_AjusteMerge", None, 1650, MAIN, P, LA)
m.seq("Flow_4", "Sub_Preparar", "Gw_AjusteMerge", [(SB_X + SB_W, 760), (1605, 760), (1605, MAIN), g_m1.left()])
t_env = m.task("Task_Enviar", "Enviar proposta ao cliente", 1770, MAIN, P, LA, type="sendTask")
m.seq("Flow_5", "Gw_AjusteMerge", "Task_Enviar", [g_m1.right(), t_env.left()])
d_prop = m.dataobject("Data_Proposta", "Proposta", 1770, 432, P, label=(1745, 462, 50, 14))
m.data_in("DIA_Proposta", "Task_Enviar", "Data_Proposta", [d_prop.top(), t_env.bottom()])

g_eb = m.gateway("Gw_Aguardar", None, 1900, MAIN, P, LA, type="eventBasedGateway")
m.seq("Flow_6", "Task_Enviar", "Gw_Aguardar", [t_env.right(), g_eb.left()])
c_resp = m.event("Catch_Resposta", "Resposta do cliente recebida", 2010, MAIN, P, LA,
                 "intermediateCatchEvent", "message", label=(1965, 325, 90, 27))
m.seq("Flow_7", "Gw_Aguardar", "Catch_Resposta", [g_eb.right(), c_resp.left()])
c_tmp = m.event("Timer_Prazo", "Prazo da proposta vencido", 1900, LOW, P, LA,
                "intermediateCatchEvent", "timer", label=(1840, 450, 80, 27))
m.seq("Flow_8", "Gw_Aguardar", "Timer_Prazo", [g_eb.bottom(), c_tmp.top()])
e_exp = m.event("End_SemResposta", "Pedido perdido sem resposta", 2010, LOW, P, LA, "endEvent",
                label=(1965, 450, 90, 27))
m.seq("Flow_9", "Timer_Prazo", "End_SemResposta", [c_tmp.right(), e_exp.left()])

g_r = m.gateway("Gw_Resposta", "Resposta do cliente?", 2120, MAIN, P, LA, label=(2128, 330, 70, 27))
m.seq("Flow_10", "Catch_Resposta", "Gw_Resposta", [c_resp.right(), g_r.left()])
t_form = m.task("Task_Formalizar", "Formalizar contratação", 2250, MAIN, P, LA)
m.seq("Flow_11", "Gw_Resposta", "Task_Formalizar", [g_r.right(), t_form.left()], "aceita",
      label=(2150, 282, 36, 14), cond=True)
e_ok = m.event("End_Contratado", "Serviço contratado", 2380, MAIN, P, LA, "endEvent", label=(2343, 325, 74, 27))
m.seq("Flow_12", "Task_Formalizar", "End_Contratado", [t_form.right(), e_ok.left()])
e_rec = m.event("End_Recusada", "Proposta recusada", 2120, TOP, P, LA, "endEvent", label=(2145, 208, 60, 27))
m.seq("Flow_13", "Gw_Resposta", "End_Recusada", [g_r.top(), e_rec.bottom()], "recusa",
      label=(2080, 250, 34, 14), cond=True)

t_aj = m.task("Task_Ajustar", "Ajustar proposta", 1880, 690, P, LB)
m.seq("Flow_14", "Gw_Resposta", "Task_Ajustar", [g_r.bottom(), (2120, 690), t_aj.right()], "pede ajuste",
      label=(2128, 600, 62, 14), cond=True)
m.seq("Flow_15", "Task_Ajustar", "Gw_AjusteMerge", [t_aj.left(), (1650, 690), g_m1.bottom()])

# ---------------- mensagens
CB = 120  # base do pool Cliente
m.msg("Msg_Pedido", "Participant_Cliente", "Start_Pedido", [(280, CB), s.top()],
      "pedido de orçamento (telefone, WhatsApp ou e-mail)", label=(288, 126, 170, 27))
m.msg("Msg_Visita", "Task_Agendar", "Participant_Cliente", [t_ag.top(), (900, CB)],
      "data da visita", label=(908, 133, 80, 14))
m.msg("Msg_Desistencia", "Participant_Cliente", "Boundary_Desistencia", [(1442, CB), b_des.top()],
      "desistência", label=(1450, 133, 70, 14))
m.msg("Msg_Proposta", "Task_Enviar", "Participant_Cliente", [t_env.top(), (1770, CB)],
      "proposta", label=(1778, 133, 50, 14))
m.msg("Msg_Resposta", "Participant_Cliente", "Catch_Resposta", [(2010, CB), c_resp.top()],
      "resposta à proposta", label=(2018, 133, 100, 14))
m.msg("Msg_Contrato", "Task_Formalizar", "Participant_Cliente", [t_form.top(), (2250, CB)],
      "contrato", label=(2258, 133, 50, 14))

# ---------------- anotações (hipóteses e evidências)
m.annotation("Ann_Canais", "Observação (04/11/2026): o site mostra telefone fixo, dois celulares e dois "
             "e-mails, sem formulário nem botão de WhatsApp. Tentativas sem resposta não chegam a iniciar "
             "o processo.", 232, 372, 160, 120, P)
m.associate("Assoc_Canais", "Ann_Canais", "Start_Pedido", [(280, 372), s.bottom()], P)
m.annotation("Ann_H2", "H2: registro informal (papel, agenda ou conversa no WhatsApp), sem a origem do pedido.",
             560, 190, 200, 55, P)
m.associate("Assoc_H2", "Ann_H2", "Task_Anotar", [(560, 218), (490, 270)], P)
m.annotation("Ann_H5", "H5: sem prazo de validade nem lembrete definidos para cobrar a resposta.",
             1800, 185, 180, 45, P)
m.associate("Assoc_H5", "Ann_H5", "Gw_Aguardar", [(1900, 230), g_eb.top()], P)
m.annotation("Ann_H7", "H7: o cliente pode desistir durante a preparação.", 1470, 440, 122, 58, P)
m.associate("Assoc_H7", "Ann_H7", "Boundary_Desistencia", [(1470, 498), (1453, 536)], P)
m.annotation("Ann_Geral", "Modelo AS-IS hipotético. Fluxo interno inferido de documentos e da observação; "
             "as hipóteses H1 a H9 serão validadas na entrevista com o proprietário.", X0, 870, 560, 40)

open(sys.argv[1], "w").write(m.xml())
