import {CASE_STUDY_BASELINE as baseline,evaluateCaseStudyROI} from './case-study-model.js?v=3.18.0';
const $=id=>document.getElementById(id);
const n=(value,places=0)=>value.toLocaleString('en-US',{maximumFractionDigits:places});
const money=value=>`${value<0?'−':''}$${n(Math.abs(value)/(Math.abs(value)>=1e9?1e9:1e6),Math.abs(value)>=1e9?2:1)}${Math.abs(value)>=1e9?'B':'M'}`;
$('model-snapshot').innerHTML=`<div><span>Fewer modeled car trips / weekday</span><strong>${n(baseline.dailyCarTripsAvoided)}</strong><small>${n(baseline.carReductionPct,1)}% fewer in a ${n(baseline.demandPersonTrips)}-trip study cohort—not an islandwide congestion percentage.</small></div><div><span>Broad capital allowance</span><strong>${money(baseline.incrementalCapital)}</strong><small>All proposed transit infrastructure and fleet; includes re-counted existing Skyline assets.</small></div><div><span>Added annual operations</span><strong>${money(baseline.incrementalAnnualOperating)}</strong><small>${money(baseline.current.annualOperating)} current → ${money(baseline.proposed.annualOperating)} proposed.</small></div>`;
function render(){
 const benefitRealization=Number($('return-benefits').value)/100,costMultiplier=Number($('return-cost').value),discountRate=Number($('return-discount').value),valueOfTime=$('return-time').value===''?20.1:Number($('return-time').value);
 const result=evaluateCaseStudyROI({benefitRealization,costMultiplier,discountRate,valueOfTime});
 $('return-benefits-value').textContent=`${n(benefitRealization*100)}%`;
 $('return-cost-value').textContent=`${n(costMultiplier,1)}×`;
 $('return-ratio').textContent=result.benefitCostRatio===null?'—':`${n(result.benefitCostRatio,3)}×`;
 $('return-verdict').textContent=result.benefitCostRatio>=1?'The benefits counted in this screen exceed its costs. The missing evidence still matters.':'The time and driving savings counted here do not cover this network’s costs.';
 $('return-benefit-total').textContent=money(result.presentValueBenefits);
 $('return-cost-total').textContent=money(result.presentValueCosts);
 $('return-npv').textContent=money(result.netPresentValue);
 const maximum=Math.max(result.presentValueCosts,result.presentValueBenefits,1);
 $('return-bars').innerHTML=`<div class="return-bar"><span>Benefits</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(0,result.presentValueBenefits)/maximum*100}%"></div></div></div><div class="return-bar"><span>Costs</span><div class="bar-track"><div class="bar-fill cost" style="width:${Math.max(0,result.presentValueCosts)/maximum*100}%"></div></div></div>`;
 const annualBreakEven=result.annualBenefitNeededToBreakEven;
 $('return-break-even').textContent=`At these settings, break-even would require ${money(annualBreakEven)} in annual benefits for 30 years, versus ${money(result.annualGrossBenefit)} counted here.`;
 $('return-method-values').textContent=`This setting counts ${money(result.annualTimeSavingsValue)} of time and ${money(result.annualVehicleSavings)} of variable driving savings each year, against ${money(result.annualOperatingCost)} of added annual operations plus ${money(result.upfrontCapital)} of upfront capital. The baseline saves ${n(baseline.dailyDriverHoursSaved)} person-hours per modeled weekday × ${baseline.demandDays} travel days = ${n(baseline.annualDriverHoursSaved)} annual person-hours; its operating plan runs ${baseline.operatingDays} days.`;
 $('return-model-note').textContent='Snapshot: October 12, 2026. Default service pattern: transfers at Pearl Highlands, four-car compatible trains, 500 planned passengers per train. This fixed comparison does not read your saved designs. Cost inputs, a 60,000-trip synthetic demand cohort, repeated weekday operations and the treatment of reused track all need refinement before an islandwide appraisal.';
}
for(const id of ['return-benefits','return-cost','return-time','return-discount'])$(id).addEventListener('input',render);
$('reset-return').addEventListener('click',()=>{$('return-benefits').value='100';$('return-cost').value='1';$('return-time').value='20.1';$('return-discount').value='0.07';render();});
render();
