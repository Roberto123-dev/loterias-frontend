/**
 * Tabela dos Duques (duplas de dezenas) — só Lotofácil.
 * Página: /analise/tabela-duques.html. Uma chamada à API; o resto é calculado no navegador.
 * Requer: config.js, loterias.js e escape-html.js.
 */
(function () {
    "use strict";

    const SLUG = "lotofacil";
    const LIMITE_API = 500; // teto do ?limit= no backend
    const ULTIMOS_PADRAO = 10;
    const LINHAS_INICIAIS = 50;

    const $ = (id) => document.getElementById(id);

    let concursos = []; // [{ concurso, dezenas }], do mais recente para o mais antigo
    let mostrarTodas = false;

    // ========== CÁLCULO (funções puras) ==========

    /**
     * Todas as duplas de min..max nos concursos recebidos:
     *   vezes    = concursos em que as duas dezenas saíram juntas
     *   falharam = concursos em que nenhuma das duas saiu
     * (nos demais saiu só uma, então vezes + falharam pode ser menor que o total)
     */
    function calcularDuques(lista, min, max) {
        const sorteios = lista.map((c) => new Set(c.dezenas));
        const duques = [];

        for (let a = min; a < max; a++) {
            for (let b = a + 1; b <= max; b++) {
                let vezes = 0;
                let falharam = 0;
                for (const sorteadas of sorteios) {
                    const saiuA = sorteadas.has(a);
                    if (saiuA !== sorteadas.has(b)) continue; // saiu só uma
                    if (saiuA) vezes++;
                    else falharam++;
                }
                const percentual = sorteios.length ? (vezes / sorteios.length) * 100 : 0;
                duques.push({ a, b, vezes, falharam, percentual });
            }
        }
        return duques;
    }

    // Empate: sempre pela ordem numérica da dupla
    function ordenarDuques(duques, ordem) {
        const criterios = {
            "mais-sorteadas": (x, y) => y.vezes - x.vezes,
            "menos-sorteadas": (x, y) => x.vezes - y.vezes,
            "mais-falharam": (x, y) => y.falharam - x.falharam,
            "por-dezena": () => 0,
        };
        const criterio = criterios[ordem] || criterios["mais-sorteadas"];
        return [...duques].sort((x, y) => criterio(x, y) || x.a - y.a || x.b - y.b);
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

    function preencherSelects() {
        const opcoes = concursos
            .map((c) => {
                const numero = escapeHtml(c.concurso);
                return `<option value="${numero}">${numero}</option>`;
            })
            .join("");
        $("concurso-inicial").innerHTML = opcoes;
        $("concurso-final").innerHTML = opcoes;
    }

    function selecionarUltimos(quantidade) {
        const indice = Math.min(quantidade, concursos.length) - 1;
        $("concurso-final").value = String(concursos[0].concurso);
        $("concurso-inicial").value = String(concursos[indice].concurso);
    }

    function linhaHTML(d) {
        const duque = `${Loterias.formatarDezena(d.a)}-${Loterias.formatarDezena(d.b)}`;
        const percentual = d.percentual.toLocaleString("pt-BR", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
        });
        return `
            <tr>
                <td class="duque">${escapeHtml(duque)}</td>
                <td>${escapeHtml(d.vezes)}</td>
                <td>${escapeHtml(d.falharam)}</td>
                <td>
                    <div class="frequencia">
                        <div class="barra" aria-hidden="true"><span style="width: ${d.percentual.toFixed(2)}%"></span></div>
                        <span class="frequencia-valor">${escapeHtml(percentual)}%</span>
                    </div>
                </td>
            </tr>`;
    }

    function renderizar() {
        const inicial = Number($("concurso-inicial").value);
        const final = Number($("concurso-final").value);
        const intervalo = concursos.filter((c) => c.concurso >= inicial && c.concurso <= final);

        const { dezenaMin, dezenaMax } = Loterias.obter(SLUG);
        const duques = ordenarDuques(
            calcularDuques(intervalo, dezenaMin, dezenaMax),
            $("ordem").value,
        );
        const visiveis = mostrarTodas ? duques : duques.slice(0, LINHAS_INICIAIS);

        const total = intervalo.length;
        $("resumo").textContent =
            `Concursos ${inicial} a ${final} (${total} concurso${total === 1 ? "" : "s"})`;
        $("tbody-duques").innerHTML = visiveis.map(linhaHTML).join("");
        $("btn-mostrar-todas").textContent = mostrarTodas
            ? `Mostrar só ${LINHAS_INICIAIS}`
            : `Mostrar todas (${duques.length})`;

        // Atalho marcado = intervalo que termina no último concurso e tem aquela quantidade
        const terminaNoUltimo = final === concursos[0].concurso;
        document.querySelectorAll("[data-ultimos]").forEach((botao) => {
            const marcado = terminaNoUltimo && total === Number(botao.dataset.ultimos);
            botao.setAttribute("aria-pressed", String(marcado));
        });
    }

    // ========== DADOS ==========

    async function carregar() {
        mostrarEstado("Carregando os concursos…", false);

        try {
            const resposta = await fetch(`${API_URL}/lotofacil?limit=${LIMITE_API}`);
            if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);

            const json = await resposta.json();
            if (!json.success || !Array.isArray(json.data)) throw new Error("Resposta inválida");

            concursos = json.data
                .map((c) => ({
                    concurso: Number(c.concurso),
                    dezenas: (c.dezenas || []).map(Number),
                }))
                .filter((c) => Number.isInteger(c.concurso) && c.dezenas.length > 0)
                .sort((x, y) => y.concurso - x.concurso);
            if (concursos.length === 0) throw new Error("Nenhum concurso recebido");

            preencherSelects();
            selecionarUltimos(ULTIMOS_PADRAO);
            renderizar();
            mostrarBloco("ferramenta");
        } catch (error) {
            if (error && error.limiteAtingido) {
                // aviso com o tempo de espera já mostrado (js/config.js)
                mostrarEstado("Muitas consultas em pouco tempo. Aguarde um pouco e tente de novo.", true);
                return;
            }
            console.error("Erro ao carregar a Tabela dos Duques:", error);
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

    // Intervalo invertido: o outro select acompanha o que acabou de mudar
    $("concurso-inicial").addEventListener("change", (event) => {
        const final = $("concurso-final");
        if (Number(event.target.value) > Number(final.value)) final.value = event.target.value;
        renderizar();
    });
    $("concurso-final").addEventListener("change", (event) => {
        const inicial = $("concurso-inicial");
        if (Number(event.target.value) < Number(inicial.value)) inicial.value = event.target.value;
        renderizar();
    });

    $("ordem").addEventListener("change", renderizar);

    $("atalhos-intervalo").addEventListener("click", (event) => {
        const botao = event.target.closest("[data-ultimos]");
        if (!botao) return;
        selecionarUltimos(Number(botao.dataset.ultimos));
        renderizar();
    });

    $("btn-mostrar-todas").addEventListener("click", () => {
        mostrarTodas = !mostrarTodas;
        renderizar();
    });

    $("btn-tentar").addEventListener("click", carregar);

    // Troca só a pedido do usuário: atualiza URL, tema e menu, e carrega sem recarregar a página
    $("btn-usar-lotofacil").addEventListener("click", () => {
        Loterias.definirAtiva(SLUG);
        iniciar();
    });

    iniciar();
})();
