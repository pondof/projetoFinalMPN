"""Processo 2 (TO-BE): Captação de pedido de orçamento pelo site novo."""
import sys
from bpmnkit import Model

m = Model("Definitions_P2")
P = "Process_Rigare_ToBe"
X0, W = 160, 2470
m.pool("Participant_Cliente", "Cliente (visitante do site)", X0, 40, W, 80)
m.pool("Participant_Rigare", "Rigare Soluções em Irrigação", X0, 170, W, 990, process=P)
m.pool("Participant_Suporte", "Suporte técnico (manutenção do sistema)", X0, 1210, W, 80)
LS = m.lane(P, "Lane_Site", "Site e API de pedidos", X0 + 30, 170, W - 30, 390)
LN = m.lane(P, "Lane_N8n", "Automação (n8n)", X0 + 30, 560, W - 30, 320)
LA = m.lane(P, "Lane_Atendimento", "Atendimento", X0 + 30, 880, W - 30, 280)
CB, SUP = 120, 1210

m.error("Error_DadosInvalidos", "Dados inválidos")
m.error("Error_FalhaAlerta", "Falha no envio do alerta")

# ---------------- Site e API
s = m.event("Start_Form", "Pedido enviado pelo formulário", 280, 440, P, LS, "startEvent", "message",
            label=(235, 465, 90, 27))
SX, SY, SW, SH = 360, 330, 580, 210
sub = m.subprocess("Sub_Registrar", "Registrar pedido na API", SX, SY, SW, SH, P, LS)
S = "Sub_Registrar"
MN, ER = 420, 500
si = m.event("Sub_Start", "Dados recebidos", 410, MN, S, None, "startEvent", label=(370, 445, 80, 14))
t_val = m.task("Task_Validar", "Validar dados no servidor", 520, MN, S, type="serviceTask")
g_val = m.gateway("Gw_Valido", "Dados válidos?", 640, MN, S, label=(600, 375, 80, 14))
t_sal = m.task("Task_Salvar", "Salvar pedido com origem", 770, MN, S, type="serviceTask")
se = m.event("Sub_End", "Pedido registrado", 880, MN, S, None, "endEvent", label=(840, 445, 80, 27))
ee = m.event("Sub_ErrEnd", "Dados inválidos", 640, ER, S, None, "endEvent", "error",
             error="Error_DadosInvalidos", label=(600, 521, 80, 14))
ds1 = m.datastore("Store_Pedidos1", "Banco de pedidos", 770, 500, S, "DataStore_Pedidos", label=(800, 494, 90, 14))
m.seq("Flow_s1", "Sub_Start", "Task_Validar", [si.right(), t_val.left()])
m.seq("Flow_s2", "Task_Validar", "Gw_Valido", [t_val.right(), g_val.left()])
m.seq("Flow_s3", "Gw_Valido", "Task_Salvar", [g_val.right(), t_sal.left()], "sim", label=(672, 402, 20, 14), cond=True)
m.seq("Flow_s4", "Gw_Valido", "Sub_ErrEnd", [g_val.bottom(), ee.top()], "não", label=(616, 450, 22, 14), cond=True)
m.seq("Flow_s5", "Task_Salvar", "Sub_End", [t_sal.right(), se.left()])
m.data_out("DOA_Salvar", "Task_Salvar", "Store_Pedidos1", [t_sal.bottom(), ds1.top()])
m.seq("Flow_1", "Start_Form", "Sub_Registrar", [s.right(), (SX, 440)])

# exceção de tempo: a API não responde
b_tmp = m.boundary("Boundary_TempoApi", "Tempo de resposta esgotado", 450, SY, "Sub_Registrar", "timer", P, LS,
                   label=(352, 282, 90, 27))
t_wpp = m.task("Task_OferecerWpp", "Oferecer WhatsApp com mensagem preenchida", 570, 240, P, LS)
e_wpp = m.event("End_Wpp", "Cliente direcionado ao WhatsApp", 690, 240, P, LS, "endEvent", "message",
                label=(715, 226, 90, 27))
m.seq("Flow_2", "Boundary_TempoApi", "Task_OferecerWpp", [b_tmp.top(), (450, 240), t_wpp.left()])
m.seq("Flow_3", "Task_OferecerWpp", "End_Wpp", [t_wpp.right(), e_wpp.left()])

# exceção interna: dados inválidos
b_err = m.boundary("Boundary_DadosInvalidos", "Dados inválidos", SX + SW - 18, SY, "Sub_Registrar", "error", P, LS,
                   label=(860, 290, 60, 27), error="Error_DadosInvalidos")
t_err = m.task("Task_MostrarErros", "Mostrar erros no formulário", 1050, SY, P, LS)
e_err = m.event("End_Correcao", "Correção solicitada ao cliente", 1170, SY, P, LS, "endEvent", "message",
                label=(1125, 355, 90, 27))
m.seq("Flow_4", "Boundary_DadosInvalidos", "Task_MostrarErros", [(SX + SW, SY), t_err.left()])
m.seq("Flow_5", "Task_MostrarErros", "End_Correcao", [t_err.right(), e_err.left()])

# caminho normal
th = m.event("Throw_Confirmacao", "Confirmação exibida ao cliente", 1290, 440, P, LS, "intermediateThrowEvent",
             "message", label=(1245, 465, 90, 27))
m.seq("Flow_6", "Sub_Registrar", "Throw_Confirmacao", [(SX + SW, 440), th.left()])

# ---------------- Automação (n8n)
NM = 690
t_al = m.task("Task_Alerta", "Enviar alerta ao responsável", 1380, NM, P, LN, type="sendTask")
m.seq("Flow_7", "Throw_Confirmacao", "Task_Alerta", [th.right(), (1380, 440), t_al.top()])
b_al = m.boundary("Boundary_FalhaAlerta", "Falha no envio do alerta", 1400, NM + 40, "Task_Alerta", "error", P, LN,
                  label=(1300, 748, 90, 27), error="Error_FalhaAlerta")
t_sup = m.task("Task_AvisarSuporte", "Avisar suporte técnico", 1520, 810, P, LN, type="sendTask")
m.seq("Flow_8", "Boundary_FalhaAlerta", "Task_AvisarSuporte", [b_al.bottom(), (1400, 810), t_sup.left()])
g_ma = m.gateway("Gw_AlertaMerge", None, 1650, NM, P, LN)
m.seq("Flow_9", "Task_Alerta", "Gw_AlertaMerge", [t_al.right(), g_ma.left()])
m.seq("Flow_10", "Task_AvisarSuporte", "Gw_AlertaMerge", [t_sup.right(), (1650, 810), g_ma.bottom()])
g_em = m.gateway("Gw_Email", "E-mail informado?", 1750, NM, P, LN, label=(1710, 640, 80, 14))
m.seq("Flow_11", "Gw_AlertaMerge", "Gw_Email", [g_ma.right(), g_em.left()])
t_conf = m.task("Task_ConfirmarEmail", "Enviar confirmação por e-mail", 1870, NM, P, LN, type="sendTask")
m.seq("Flow_12", "Gw_Email", "Task_ConfirmarEmail", [g_em.right(), t_conf.left()], "sim",
      label=(1780, 672, 20, 14), cond=True)
g_mb = m.gateway("Gw_EmailMerge", None, 2000, NM, P, LN)
m.seq("Flow_13", "Task_ConfirmarEmail", "Gw_EmailMerge", [t_conf.right(), g_mb.left()])
m.seq("Flow_14", "Gw_Email", "Gw_EmailMerge", [g_em.bottom(), (1750, 780), (2000, 780), g_mb.bottom()], "não",
      label=(1758, 750, 22, 14), cond=True)

# ---------------- Atendimento
AM = 990
t_resp = m.task("Task_Responder", "Responder ao cliente", 2150, AM, P, LA, type="userTask")
m.seq("Flow_15", "Gw_EmailMerge", "Task_Responder", [g_mb.right(), (2060, NM), (2060, AM), t_resp.left()])
b_lem = m.boundary("Boundary_Lembrete", "Prazo de resposta vencido", 2180, AM - 40, "Task_Responder", "timer", P, LA,
                   cancel=False, label=(2195, 900, 80, 27))
t_lem = m.task("Task_Lembrete", "Enviar lembrete ao responsável", 2290, NM, P, LN, type="sendTask")
e_lem = m.event("End_Lembrete", "Lembrete enviado", 2420, NM, P, LN, "endEvent", label=(2385, 715, 70, 14))
m.seq("Flow_16", "Boundary_Lembrete", "Task_Lembrete", [b_lem.top(), (2180, NM), t_lem.left()])
m.seq("Flow_17", "Task_Lembrete", "End_Lembrete", [t_lem.right(), e_lem.left()])

g_esc = m.gateway("Gw_Escopo", "Pedido dentro do escopo da Rigare?", 2300, AM, P, LA, label=(2318, 1012, 100, 27))
m.seq("Flow_18", "Task_Responder", "Gw_Escopo", [t_resp.right(), g_esc.left()])
e_fwd = m.event("End_Encaminhado", "Pedido encaminhado para orçamento", 2430, AM, P, LA, "endEvent",
                label=(2385, 924, 90, 27))
m.seq("Flow_19", "Gw_Escopo", "End_Encaminhado", [g_esc.right(), e_fwd.left()], "sim",
      label=(2335, 970, 20, 14), cond=True)
t_desc = m.task("Task_Descartar", "Registrar motivo do descarte", 2430, 1090, P, LA)
e_desc = m.event("End_Descartado", "Pedido descartado", 2560, 1090, P, LA, "endEvent", label=(2523, 1115, 74, 14))
m.seq("Flow_20", "Gw_Escopo", "Task_Descartar", [g_esc.bottom(), (2300, 1090), t_desc.left()], "não",
      label=(2308, 1060, 22, 14), cond=True)
m.seq("Flow_21", "Task_Descartar", "End_Descartado", [t_desc.right(), e_desc.left()])
ds2 = m.datastore("Store_Pedidos2", "Banco de pedidos", 2150, 1100, P, "DataStore_Pedidos", label=(2045, 1093, 80, 14))
m.data_out("DOA_Respondido", "Task_Responder", "Store_Pedidos2", [t_resp.bottom(), ds2.top()])
m.data_out("DOA_Motivo", "Task_Descartar", "Store_Pedidos2", [t_desc.bottom(), (2430, 1145), (2150, 1145), ds2.bottom()])

# ---------------- mensagens
m.msg("Msg_Pedido", "Participant_Cliente", "Start_Form", [(280, CB), s.top()],
      "pedido de orçamento (formulário)", label=(288, 133, 170, 14))
m.msg("Msg_Wpp", "End_Wpp", "Participant_Cliente", [e_wpp.top(), (690, CB)],
      "WhatsApp com mensagem pronta", label=(698, 126, 100, 27))
m.msg("Msg_Erros", "End_Correcao", "Participant_Cliente", [e_err.top(), (1170, CB)],
      "campos a corrigir", label=(1076, 133, 90, 14))
m.msg("Msg_Confirmacao", "Throw_Confirmacao", "Participant_Cliente", [th.top(), (1290, CB)],
      "confirmação na tela", label=(1298, 133, 100, 14))
m.msg("Msg_Email", "Task_ConfirmarEmail", "Participant_Cliente", [t_conf.top(), (1870, CB)],
      "e-mail de confirmação", label=(1878, 133, 110, 14))
m.msg("Msg_Contato", "Task_Responder", "Participant_Cliente", [t_resp.top(dx=-20), (2130, CB)],
      "contato da equipe (WhatsApp ou telefone)", label=(2138, 126, 130, 27))
m.msg("Msg_Falha", "Task_AvisarSuporte", "Participant_Suporte", [t_sup.bottom(), (1520, SUP)],
      "aviso de falha", label=(1528, 1175, 80, 14))

# ---------------- anotações
m.annotation("Ann_Alerta", "Alerta por e-mail desde o início; por WhatsApp se a API oficial for aprovada.",
             1450, 580, 220, 45, P)
m.associate("Assoc_Alerta", "Ann_Alerta", "Task_Alerta", [(1450, 625), (1430, 650)], P)
m.annotation("Ann_Dados", "O formulário mantém os dados digitados.", 300, 182, 135, 45, P)
m.associate("Assoc_Dados", "Ann_Dados", "Task_OferecerWpp", [(435, 205), (520, 215)], P)
m.annotation("Ann_Respondido", "Concluída quando o responsável marca o pedido como respondido.", 1880, 1030, 170, 45, P)
m.associate("Assoc_Respondido", "Ann_Respondido", "Task_Responder", [(2050, 1052), (2100, 1020)], P)
m.annotation("Ann_Lembrete", "Evento de tempo não interruptivo: repete a cada [prazo a definir] enquanto o pedido "
             "estiver sem resposta.", 2240, 760, 230, 58, P)
m.associate("Assoc_Lembrete", "Ann_Lembrete", "Task_Lembrete", [(2290, 760), t_lem.bottom()], P)
m.annotation("Ann_Continua", "Continua no Processo 1, a partir de \"Preparar proposta técnica\".", 2482, 940, 140, 45, P)
m.associate("Assoc_Continua", "Ann_Continua", "End_Encaminhado", [(2482, 962), (2448, 980)], P)
m.annotation("Ann_Geral", "Modelo TO-BE, a partir do plano do projeto, do protótipo de telas e do fluxo do n8n. "
             "WhatsApp e telefone continuam disponíveis em todas as páginas e seguem o Processo 1.",
             X0, 1310, 700, 40)

open(sys.argv[1], "w").write(m.xml())
