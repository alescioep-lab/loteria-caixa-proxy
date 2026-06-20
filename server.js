const express = require("express");
const axios = require("axios");
const NodeCache = require("node-cache");

const app = express();
const PORT = process.env.PORT || 3000;

// Cache de 5 minutos para evitar bater toda hora na API da Caixa
const cache = new NodeCache({ stdTTL: 300 });

// Mapeamento das modalidades aceitas -> endpoint da Caixa
const MODALIDADES = [
  "lotofacil",
  "megasena",
  "quina",
  "lotomania",
  "timemania",
  "duplasena",
  "federal",
  "diadesorte",
  "supersete",
  "maismilionaria",
];

// Headers que simulam um navegador real, para reduzir chance de bloqueio
const HEADERS_NAVEGADOR = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "pt-BR,pt;q=0.9",
  Referer: "https://loterias.caixa.gov.br/",
  Origin: "https://loterias.caixa.gov.br",
};

const CAIXA_BASE_URL = "https://servicebus2.caixa.gov.br/portaldeloterias/api";

async function buscarNaCaixa(modalidade, concurso) {
  const url = concurso
    ? `${CAIXA_BASE_URL}/${modalidade}/${concurso}`
    : `${CAIXA_BASE_URL}/${modalidade}`;

  const resposta = await axios.get(url, {
    headers: HEADERS_NAVEGADOR,
    timeout: 15000,
  });

  return resposta.data;
}

function validarModalidade(req, res, next) {
  const { modalidade } = req.params;
  if (!MODALIDADES.includes(modalidade)) {
    return res.status(400).json({
      erro: `Modalidade '${modalidade}' invalida.`,
      modalidades_aceitas: MODALIDADES,
    });
  }
  next();
}

// Healthcheck - usado pelo Easypanel para saber se o container esta de pe
app.get("/", (req, res) => {
  res.json({
    status: "ok",
    servico: "Loteria Caixa Proxy API",
    modalidades: MODALIDADES,
    exemplo: "/api/lotofacil/latest",
  });
});

// Endpoint principal: /api/:modalidade/latest
app.get("/api/:modalidade/latest", validarModalidade, async (req, res) => {
  const { modalidade } = req.params;
  const cacheKey = `${modalidade}:latest`;

  const emCache = cache.get(cacheKey);
  if (emCache) {
    return res.json(emCache);
  }

  try {
    const dados = await buscarNaCaixa(modalidade);
    cache.set(cacheKey, dados);
    res.json(dados);
  } catch (erro) {
    console.error(`Erro ao buscar ${modalidade}:`, erro.message);
    res.status(502).json({
      erro: "Falha ao consultar a API da Caixa",
      detalhe: erro.message,
    });
  }
});

// Endpoint por concurso especifico: /api/:modalidade/:concurso
app.get("/api/:modalidade/:concurso", validarModalidade, async (req, res) => {
  const { modalidade, concurso } = req.params;
  const cacheKey = `${modalidade}:${concurso}`;

  const emCache = cache.get(cacheKey);
  if (emCache) {
    return res.json(emCache);
  }

  try {
    const dados = await buscarNaCaixa(modalidade, concurso);
    cache.set(cacheKey, dados);
    res.json(dados);
  } catch (erro) {
    console.error(`Erro ao buscar ${modalidade}/${concurso}:`, erro.message);
    res.status(502).json({
      erro: "Falha ao consultar a API da Caixa",
      detalhe: erro.message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`Loteria Caixa Proxy API rodando na porta ${PORT}`);
});
