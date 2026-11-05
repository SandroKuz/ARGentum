/**
 * ROI-калькулятор для /business — чистый клиентский расчёт,
 * никакого бэкенда. Показывает стоимость возвратов сейчас и
 * экономию при допущении «возвраты −30%» (сценарий, не обещание — МАРТ).
 */
import { useState, useId } from "react";

function formatByn(value: number): string {
  // Разбиваем на группы по 3 цифры с неразрывным пробелом
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function RoiCalculator() {
  const [avgCheck, setAvgCheck] = useState(1500);
  const [orders, setOrders] = useState(50);
  const [returnRate, setReturnRate] = useState(15);

  const uid = useId();

  const returnCost = avgCheck * orders * (returnRate / 100);
  const saving = returnCost * 0.3;

  return (
    <div className="roi-card" aria-label="Калькулятор ROI">
      <div className="roi-card-header">
        <span className="roi-badge">Калькулятор</span>
        <h3 className="roi-title">Сколько стоят ваши возвраты?</h3>
      </div>

      <div className="roi-fields">
        {/* Средний чек */}
        <div className="roi-field">
          <div className="roi-field-top">
            <label className="roi-label" htmlFor={`${uid}-check`}>
              Средний чек
            </label>
            <span className="roi-field-val">{formatByn(avgCheck)} BYN</span>
          </div>
          <input
            id={`${uid}-check`}
            type="range"
            className="roi-slider"
            min={100}
            max={15000}
            step={100}
            value={avgCheck}
            onChange={e => setAvgCheck(Number(e.target.value))}
            aria-valuetext={`${formatByn(avgCheck)} BYN`}
            style={{ ["--p" as never]: `${((avgCheck - 100) / (15000 - 100)) * 100}%` }}
          />
          <div className="roi-slider-ticks">
            <span>100</span>
            <span>15 000 BYN</span>
          </div>
        </div>

        {/* Заказов в месяц */}
        <div className="roi-field">
          <div className="roi-field-top">
            <label className="roi-label" htmlFor={`${uid}-orders`}>
              Заказов в месяц
            </label>
            <span className="roi-field-val">{orders}</span>
          </div>
          <input
            id={`${uid}-orders`}
            type="range"
            className="roi-slider"
            min={5}
            max={500}
            step={5}
            value={orders}
            onChange={e => setOrders(Number(e.target.value))}
            aria-valuetext={`${orders} заказов`}
            style={{ ["--p" as never]: `${((orders - 5) / (500 - 5)) * 100}%` }}
          />
          <div className="roi-slider-ticks">
            <span>5</span>
            <span>500</span>
          </div>
        </div>

        {/* % возвратов */}
        <div className="roi-field">
          <div className="roi-field-top">
            <label className="roi-label" htmlFor={`${uid}-rate`}>
              Текущий % возвратов
            </label>
            <span className="roi-field-val">{returnRate}%</span>
          </div>
          <input
            id={`${uid}-rate`}
            type="range"
            className="roi-slider"
            min={1}
            max={40}
            step={1}
            value={returnRate}
            onChange={e => setReturnRate(Number(e.target.value))}
            aria-valuetext={`${returnRate}%`}
            style={{ ["--p" as never]: `${((returnRate - 1) / (40 - 1)) * 100}%` }}
          />
          <div className="roi-slider-ticks">
            <span>1%</span>
            <span>40%</span>
          </div>
        </div>
      </div>

      <div className="roi-results">
        <div className="roi-result-row">
          <span className="roi-result-label">Возвраты сейчас стоят вам</span>
          <span key={returnCost} className="roi-result-num roi-result-num--loss">
            ≈ {formatByn(returnCost)} BYN/мес
          </span>
        </div>
        <div className="roi-divider-line" aria-hidden="true" />
        <div className="roi-result-row roi-result-row--gain">
          <span className="roi-result-label">
            Если возвратов станет на 30% меньше*
          </span>
          <span key={saving} className="roi-result-num roi-result-num--gain">
            ≈ {formatByn(saving)} BYN/мес
          </span>
        </div>
      </div>

      <p className="roi-disclaimer">
        * Это допущение для расчёта, а не обещание результата.
        Реальный эффект зависит от товара и магазина.
      </p>
    </div>
  );
}
