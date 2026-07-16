package com.fincontrol.servlet;

import com.fincontrol.dao.*;
import com.fincontrol.model.*;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonDeserializer;
import com.google.gson.JsonSerializer;

import javax.servlet.ServletException;
import javax.servlet.annotation.WebServlet;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.PrintWriter;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Servlet para API do Dashboard
 */
@WebServlet("/api/dashboard/*")
public class DashboardServlet extends HttpServlet {
    
    private TransactionDAO transactionDAO = new TransactionDAO();
    private BankAccountDAO bankAccountDAO = new BankAccountDAO();
    private AccountPayableDAO accountPayableDAO = new AccountPayableDAO();
    private AccountReceivableDAO accountReceivableDAO = new AccountReceivableDAO();
    private BudgetDAO budgetDAO = new BudgetDAO();
    private FinancialGoalDAO financialGoalDAO = new FinancialGoalDAO();
    private Gson gson;
    
    @Override
    public void init() throws ServletException {
        gson = createGson();
    }
    
    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        setCorsHeaders(response);
        response.setContentType("application/json;charset=UTF-8");
        
        try {
            LocalDate today = LocalDate.now();
            int year = today.getYear();
            int month = today.getMonthValue();
            
            // Resumo financeiro do mês
            BigDecimal income = transactionDAO.getTotalByType("income", year, month);
            BigDecimal expenses = transactionDAO.getTotalByType("expense", year, month);
            BigDecimal balance = income.subtract(expenses);
            
            // Saldo total das contas
            BigDecimal totalBalance = bankAccountDAO.getTotalBalance();
            
            // Contas a pagar pendentes
            List<AccountPayable> pendingPayables = accountPayableDAO.findPending();
            BigDecimal totalPayables = pendingPayables.stream()
                    .map(AccountPayable::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            
            // Contas vencidas
            List<AccountPayable> overduePayables = accountPayableDAO.findOverdue();
            
            // Contas a receber pendentes
            List<AccountReceivable> pendingReceivables = accountReceivableDAO.findPending();
            BigDecimal totalReceivables = pendingReceivables.stream()
                    .map(AccountReceivable::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            
            // Orçamentos do mês
            List<Budget> budgets = budgetDAO.findByMonth(year, month);
            BigDecimal totalBudgeted = budgetDAO.getTotalBudgeted(year, month);
            
            // Metas ativas
            List<FinancialGoal> activeGoals = financialGoalDAO.findActive();
            
            // Últimas transações
            List<Transaction> recentTransactions = transactionDAO.findByMonth(year, month);
            if (recentTransactions.size() > 10) {
                recentTransactions = recentTransactions.subList(0, 10);
            }
            
            // Contas bancárias
            List<BankAccount> bankAccounts = bankAccountDAO.findAll();
            
            // Montar resposta
            Map<String, Object> dashboard = new HashMap<>();
            
            // Resumo mensal
            Map<String, Object> monthlySummary = new HashMap<>();
            monthlySummary.put("income", income);
            monthlySummary.put("expenses", expenses);
            monthlySummary.put("balance", balance);
            monthlySummary.put("month", month);
            monthlySummary.put("year", year);
            dashboard.put("monthlySummary", monthlySummary);
            
            // Totais
            dashboard.put("totalBalance", totalBalance);
            dashboard.put("totalPayables", totalPayables);
            dashboard.put("totalReceivables", totalReceivables);
            dashboard.put("totalBudgeted", totalBudgeted);
            
            // Alertas
            Map<String, Object> alerts = new HashMap<>();
            alerts.put("overdueCount", overduePayables.size());
            alerts.put("overduePayables", overduePayables);
            alerts.put("pendingPayablesCount", pendingPayables.size());
            dashboard.put("alerts", alerts);
            
            // Listas
            dashboard.put("recentTransactions", recentTransactions);
            dashboard.put("bankAccounts", bankAccounts);
            dashboard.put("budgets", budgets);
            dashboard.put("activeGoals", activeGoals);
            
            writeJson(response, dashboard);
            
        } catch (Exception e) {
            e.printStackTrace();
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            writeJson(response, Map.of("error", e.getMessage()));
        }
    }
    
    @Override
    protected void doOptions(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        setCorsHeaders(response);
        response.setStatus(HttpServletResponse.SC_OK);
    }
    
    private void setCorsHeaders(HttpServletResponse response) {
        response.setHeader("Access-Control-Allow-Origin", "*");
        response.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
        response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    
    private void writeJson(HttpServletResponse response, Object obj) throws IOException {
        PrintWriter out = response.getWriter();
        out.print(gson.toJson(obj));
        out.flush();
    }
    
    private Gson createGson() {
        return new GsonBuilder()
            .registerTypeAdapter(LocalDate.class, (JsonSerializer<LocalDate>) 
                (src, typeOfSrc, context) -> context.serialize(src.toString()))
            .registerTypeAdapter(LocalDate.class, (JsonDeserializer<LocalDate>) 
                (json, typeOfT, context) -> LocalDate.parse(json.getAsString()))
            .registerTypeAdapter(LocalDateTime.class, (JsonSerializer<LocalDateTime>) 
                (src, typeOfSrc, context) -> context.serialize(src.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)))
            .registerTypeAdapter(LocalDateTime.class, (JsonDeserializer<LocalDateTime>) 
                (json, typeOfT, context) -> LocalDateTime.parse(json.getAsString(), DateTimeFormatter.ISO_LOCAL_DATE_TIME))
            .create();
    }
}
