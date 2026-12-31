function lerCSV(caminho) {
  return new Promise((resolve, reject) => {
    Papa.parse(caminho, {
      download: true,
      header: true,
      skipEmptyLines: true,
      complete: resultado => resolve(resultado.data),
      error: reject
    });
  });
}

let dados = [];
let grafico;
const media = lista =>
  lista.length ? (lista.reduce((s, v) => s + v, 0) / lista.length).toFixed(2) : '-';
const escrever = (id, valor) => document.getElementById(id).textContent = valor;

async function iniciar() {
  const pedidos = await lerCSV('dados/olist_orders_dataset.csv');
  const clientes = await lerCSV('dados/olist_customers_dataset.csv');
  const notas = await lerCSV('dados/olist_order_reviews_dataset.csv');

  const estado = new Map(clientes.map(c => [c.customer_id, c.customer_state]));
  const nota = new Map(notas.map(n => [n.order_id, Number(n.review_score)]));

  dados = pedidos
    .filter(p => p.order_status === 'delivered' && p.order_delivered_customer_date)
    .map(p => ({
      uf: estado.get(p.customer_id),
      ano: p.order_purchase_timestamp.slice(0, 4),
      nota: nota.get(p.order_id),
      atrasado: p.order_delivered_customer_date.slice(0, 10) >
                p.order_estimated_delivery_date.slice(0, 10)
    }));

  const select = document.getElementById('ano');
  [...new Set(dados.map(d => d.ano))].sort()
    .forEach(ano => select.add(new Option(ano, ano)));
  select.addEventListener('change', atualizar);
  atualizar();
}

function atualizar() {
  const ano = document.getElementById('ano').value;
  const lista = dados.filter(d => !ano || d.ano === ano);
    parar();
  listaAtual = lista;
  const atrasados = lista.filter(d => d.atrasado);
  const notasDe = itens => itens.map(d => d.nota).filter(n => n);

  escrever('total', lista.length.toLocaleString('pt-BR'));
  escrever('taxa', (100 * atrasados.length / lista.length).toFixed(1) + '%');
  escrever('notaPrazo', media(notasDe(lista.filter(d => !d.atrasado))));
  escrever('notaAtraso', media(notasDe(atrasados)));

  const resumo = {};
  for (const d of lista) {
    resumo[d.uf] ??= { total: 0, atrasados: 0 };
    resumo[d.uf].total++;
    if (d.atrasado) resumo[d.uf].atrasados++;
  }
  const ranking = Object.entries(resumo)
    .filter(([uf, r]) => r.total >= 30)
    .map(([uf, r]) => ({ uf, taxa: 100 * r.atrasados / r.total }))
    .sort((a, b) => b.taxa - a.taxa)
    .slice(0, 10);

  grafico?.destroy(); // apaga o gráfico antigo antes de desenhar o novo
  grafico = new Chart(document.getElementById('graficoEstados'), {
    type: 'bar',
    data: {
      labels: ranking.map(r => r.uf),
      datasets: [{
        label: '% de pedidos atrasados',
        data: ranking.map(r => r.taxa.toFixed(1)),
        backgroundColor: '#e75a92',
        borderRadius: 8
      }]
    }
  });
}
let listaAtual = [];
let timer;
let simulados = [];
const botao = document.getElementById('simular');
const popup = document.getElementById('popup');

function novoPedido() {
  const comNota = listaAtual.filter(d => d.nota);
  const pedido = comNota[Math.floor(Math.random() * comNota.length)];
  simulados.push(pedido);

  const atrasados = simulados.filter(d => d.atrasado);
  const noPrazo = simulados.filter(d => !d.atrasado);
  escrever('total', simulados.length);
  escrever('taxa', (100 * atrasados.length / simulados.length).toFixed(1) + '%');
  escrever('notaPrazo', media(noPrazo.map(d => d.nota)));
  escrever('notaAtraso', media(atrasados.map(d => d.nota)));

  const porEstado = {};
  for (const d of simulados) {
    porEstado[d.uf] ??= { total: 0, atrasados: 0 };
    porEstado[d.uf].total++;
    if (d.atrasado) porEstado[d.uf].atrasados++;
  }

  const top = Object.entries(porEstado)
    .map(([uf, r]) => ({ uf, taxa: 100 * r.atrasados / r.total, total: r.total }))
    .sort((a, b) => b.taxa - a.taxa || b.total - a.total)
    .slice(0, 10);

  grafico.data.labels = top.map(r => r.uf);
  grafico.data.datasets[0].data = top.map(r => r.taxa.toFixed(1));
  grafico.update();

  popup.textContent = `Cliente de ${pedido.uf} deu nota ${pedido.nota} ⭐ ` +
    (pedido.atrasado ? '(entrega atrasada)' : '(entrega no prazo)');
  popup.classList.add('visivel');
  setTimeout(() => popup.classList.remove('visivel'), 2500);
}

function parar() {
  clearInterval(timer);
  timer = null;
  botao.textContent = '▶ Simular ao vivo';
}

botao.addEventListener('click', () => {
  if (!listaAtual.length) return; 
  if (timer) return atualizar(); 
  simulados = [];
  novoPedido();
  timer = setInterval(novoPedido, 3000);
  botao.textContent = '■ Parar simulação';
});

iniciar();