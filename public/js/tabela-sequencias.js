/**
 * Sequências e Saltos (grupos de dezenas consecutivas) — só Lotofácil.
 * Página: /analise/tabela-sequencias.html. Uma chamada à API; o resto é calculado no navegador.
 * Requer: config.js, loterias.js e escape-html.js.
 */
(function () {
    "use strict";

    const SLUG = "lotofacil";
    const MAX_ROTULO_COMPLETO = 4; // até aqui "01-02-03"; acima, "01 a 05"

    const $ = (id) => document.getElementById(id);

    let concursos = []; // [{ concurso, dezenas }], do mais antigo para o mais recente
    let intervalo = { inicial: 0, final: 0 };

    // Cada tabela tem a sua ordenação
    const ordens = {
        sequencia: { coluna: "grupo", direcao: "asc" },
        salto: { coluna: "grupo", direcao: "asc" },
    };

    // ========== CÁLCULO (funções puras) ==========

    /**
     * Grupos de `tamanho` dezenas consecutivas de min..max nos concursos recebidos:
     *   sequencia = concursos em que TODAS as dezenas do grupo saíram
     *   salto     = concursos em que NENHUMA dezena do grupo saiu
     */
    function calcularGrupos(lista, tamanho, min, max) {
        const sorteios = lista.map((c) => new Set(c.dezenas));
        const grupos = [];

        for (let inicio = min; inicio + tamanho - 1 <= max; inicio++) {
            let sequencia = 0;
            let salto = 0;
            for (const sorteadas of sorteios) {
                let saidas = 0;
                for (let d = inicio; d < inicio + tamanho; d++) {
                    if (sorteadas.has(d)) saidas++;
                }
                if (saidas === tamanho) sequencia++;
                else if (saidas === 0) salto++;
            }
            grupos.push({ inicio, sequencia, salto });
        }
        return grupos;
    }

    // linhas: [{ inicio, vezes }]. "vezes" e "percentual" dão a mesma ordem (o total é o mesmo).
    // Empate: sempre pela ordem numérica do grupo.
    function ordenarLinhas(linhas, coluna, direcao) {
        const campo = coluna === "grupo" ? "inicio" : "vezes";
        const sinal = direcao === "desc" ? -1 : 1;
        return [...linhas].sort((x, y) => sinal * (x[campo] - y[campo]) || x.inicio - y.inicio);
    }

    // Intervalo dentro de primeiro..ultimo. Invertido: o outro campo acompanha o que mudou.
    // Campo vazio ou inválido: mantém o valor que estava.
    function ajustarIntervalo(atual, campo, texto, primeiro, ultimo) {
        const numero = Math.trunc(Number(texto));
        if (String(texto).trim() === "" || !Number.isFinite(numero)) return { ...atual };

        const novo = { ...atual, [campo]: Math.min(Math.max(numero, primeiro), ultimo) };
        if (novo.inicial > novo.final) {
            novo[campo === "inicial" ? "final" : "inicial"] = novo[campo];
        }
        return novo;
    }

    // ========== TELA ==========

    // Mostra só um bloco por vez: "aviso-loteria", "estado" ou "ferramenta"
    function mostrarBloco(id) {
        ["aviso-loteria", "estado", "ferramenta"].forEach((bloco) => {
            $(bloco).hidden = bloco !== id;
        });
    }

    function mostrarEstado(texto, podeTentar) {
        $("estado-texto").textContent = texto;
        $("btn-tentar").hidden = !podeTentar;
        mostrarBloco("estado");
    }

    const primeiroConcurso = () => concursos[0].concurso;
    const ultimoConcurso = () => concursos[concursos.length - 1].concurso;

    function selecionarUltimos(quantidade) {
        const indice = quantidade === "todos" ? 0 : Math.max(0, concursos.length - Number(quantidade));
        intervalo = { inicial: concursos[indice].concurso, final: ultimoConcurso() };
    }

    function rotuloGrupo(inicio, tamanho) {
        const fim = inicio + tamanho - 1;
        if (tamanho > MAX_ROTULO_COMPLETO) {
            return `${Loterias.formatarDezena(inicio)} a ${Loterias.formatarDezena(fim)}`;
        }
        const dezenas = [];
        for (let d = inicio; d <= fim; d++) dezenas.push(Loterias.formatarDezena(d));
        return dezenas.join("-");
    }

    function linhaHTML(linha, tamanho, total, maior) {
        const percentual = total ? (linha.vezes / total) * 100 : 0;
        const larguraBarra = maior ? (linha.vezes / maior) * 100 : 0;
        const texto = percentual.toLocaleString("pt-BR", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
        return `
            <tr>
                <td class="grupo">${escapeHtml(rotuloGrupo(linha.inicio, tamanho))}</td>
                <td>${escapeHtml(linha.vezes)}</td>
                <td>
                    <div class="frequencia">
                        <div class="barra" aria-hidden="true"><span style="width: ${larguraBarra.toFixed(2)}%"></span></div>
                        <span class="frequencia-valor">${escapeHtml(texto)}%</span>
                    </div>
                </td>
            </tr>`;
    }

    // nome: "sequencia" ou "salto"
    function renderizarTabela(nome, grupos, tamanho, total) {
        const { coluna, direcao } = ordens[nome];
        const tabela = document.querySelector(`[data-tabela="${nome}"]`);
        const linhas = grupos.map((g) => ({ inicio: g.inicio, vezes: g[nome] }));
        const maior = Math.max(...linhas.map((l) => l.vezes));

        tabela.querySelector("tbody").innerHTML = ordenarLinhas(linhas, coluna, direcao)
            .map((l) => linhaHTML(l, tamanho, total, maior))
            .join("");

        tabela.querySelectorAll("th").forEach((th) => {
            const ativa = th.dataset.coluna === coluna;
            const icone = !ativa ? "bi-arrow-down-up" : direcao === "asc" ? "bi-caret-up-fill" : "bi-caret-down-fill";
            if (ativa) th.setAttribute("aria-sort", direcao === "asc" ? "ascending" : "descending");
            else th.removeAttribute("aria-sort");
            th.querySelector("i").className = `bi ${icone}`;
        });
    }

    function renderizar() {
        const { inicial, final } = intervalo;
        const tamanho = Number($("tamanho").value);
        const lista = concursos.filter((c) => c.concurso >= inicial && c.concurso <= final);
        const total = lista.length;

        $("concurso-inicial").value = inicial;
        $("concurso-final").value = final;
        $("resumo").textContent =
            `Concursos ${inicial} a ${final} (${total} concurso${total === 1 ? "" : "s"}), grupos de ${tamanho} dezenas`;

        const { dezenaMin, dezenaMax } = Loterias.obter(SLUG);
        const grupos = calcularGrupos(lista, tamanho, dezenaMin, dezenaMax);
        renderizarTabela("sequencia", grupos, tamanho, total);
        renderizarTabela("salto", grupos, tamanho, total);

        // Atalho marcado = intervalo que termina no último concurso e tem aquela quantidade
        const terminaNoUltimo = final === ultimoConcurso();
        document.querySelectorAll("[data-ultimos]").forEach((botao) => {
            const { ultimos } = botao.dataset;
            const quantidade = ultimos === "todos" ? concursos.length : Number(ultimos);
            botao.setAttribute("aria-pressed", String(terminaNoUltimo && total === quantidade));
        });
    }

    // ========== DADOS ==========

    async function carregar() {
        mostrarEstado("Carregando os concursos…", false);

        try {
            const resposta = await fetch(`${API_URL}/lotofacil/historico`);
            if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

            const json = await resposta.json();
            if (!json.success || !Array.isArray(json.data)) throw new Error("Resposta inválida");

            // data = [[concurso, [dezenas]], ...]
            concursos = json.data
                .map(([concurso, dezenas]) => ({
                    concurso: Number(concurso),
                    dezenas: (dezenas || []).map(Number),
                }))
                .filter((c) => Number.isInteger(c.concurso) && c.dezenas.length > 0)
                .sort((x, y) => x.concurso - y.concurso);
            if (concursos.length === 0) throw new Error("Nenhum concurso recebido");

            ["concurso-inicial", "concurso-final"].forEach((id) => {
                $(id).min = primeiroConcurso();
                $(id).max = ultimoConcurso();
            });
            selecionarUltimos("todos");
            renderizar();
            mostrarBloco("ferramenta");
        } catch (error) {
            if (error && error.limiteAtingido) {
                // aviso com o tempo de espera já mostrado (js/config.js)
                mostrarEstado("Muitas consultas em pouco tempo. Aguarde um pouco e tente de novo.", true);
                return;
            }
            console.error("Erro ao carregar Sequências e Saltos:", error);
            mostrarEstado("Não foi possível carregar os concursos agora.", true);
        }
    }

    function iniciar() {
        if (Loterias.ativa() !== SLUG) {
            mostrarBloco("aviso-loteria");
            return;
        }
        carregar();
    }

    // ========== EVENTOS ==========

    function aoMudarIntervalo(campo, event) {
        intervalo = ajustarIntervalo(
            intervalo,
            campo,
            event.target.value,
            primeiroConcurso(),
            ultimoConcurso(),
        );
        renderizar();
    }
    $("concurso-inicial").addEventListener("change", (event) => aoMudarIntervalo("inicial", event));
    $("concurso-final").addEventListener("change", (event) => aoMudarIntervalo("final", event));

    $("tamanho").addEventListener("change", renderizar);

    $("atalhos-intervalo").addEventListener("click", (event) => {
        const botao = event.target.closest("[data-ultimos]");
        if (!botao) return;
        selecionarUltimos(botao.dataset.ultimos);
        renderizar();
    });

    // Cabeçalho: 1º clique em Grupo = crescente; em Vezes ou % = maior primeiro. Repetir inverte.
    document.querySelectorAll("[data-tabela]").forEach((tabela) => {
        tabela.querySelector("thead").addEventListener("click", (event) => {
            const botao = event.target.closest(".btn-ordenar");
            if (!botao) return;
            const { coluna } = botao.closest("th").dataset;
            const ordem = ordens[tabela.dataset.tabela];
            if (ordem.coluna === coluna) {
                ordem.direcao = ordem.direcao === "asc" ? "desc" : "asc";
            } else {
                ordem.coluna = coluna;
                ordem.direcao = coluna === "grupo" ? "asc" : "desc";
            }
            renderizar();
        });
    });

    $("btn-tentar").addEventListener("click", carregar);

    // Troca só a pedido do usuário: atualiza URL, tema e menu, e carrega sem recarregar a página
    $("btn-usar-lotofacil").addEventListener("click", () => {
        Loterias.definirAtiva(SLUG);
        iniciar();
    });

    iniciar();
})();
