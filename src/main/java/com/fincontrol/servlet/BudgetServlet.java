package com.fincontrol.servlet;

import com.fincontrol.dao.BudgetDAO;
import com.fincontrol.model.Budget;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;

import javax.servlet.ServletException;
import javax.servlet.annotation.WebServlet;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.PrintWriter;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Servlet para gerenciamento de orçamentos
 */
@WebServlet("/api/budgets/*")
public class BudgetServlet extends HttpServlet {
    
    private final BudgetDAO budgetDAO = new BudgetDAO();
    private final Gson gson = new GsonBuilder()
            .setDateFormat("yyyy-MM-dd")
            .create();
    
    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        
        PrintWriter out = response.getWriter();
        String pathInfo = request.getPathInfo();
        
        try {
            if (pathInfo == null || pathInfo.equals("/")) {
                // Verificar se há filtro por mês/ano
                String yearParam = request.getParameter("year");
                String monthParam = request.getParameter("month");
                
                List<Budget> budgets;
                
                if (yearParam != null && monthParam != null) {
                    int year = Integer.parseInt(yearParam);
                    int month = Integer.parseInt(monthParam);
                    budgets = budgetDAO.findByMonth(year, month);
                } else {
                    budgets = budgetDAO.findAll();
                }
                
                out.print(gson.toJson(budgets));
            } else if (pathInfo.equals("/current")) {
                // Orçamentos do mês atual
                LocalDate now = LocalDate.now();
                List<Budget> budgets = budgetDAO.findByMonth(now.getYear(), now.getMonthValue());
                out.print(gson.toJson(budgets));
            } else {
                // Buscar por ID
                Long id = Long.parseLong(pathInfo.substring(1));
                Budget budget = budgetDAO.findById(id);
                
                if (budget != null) {
                    out.print(gson.toJson(budget));
                } else {
                    response.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    out.print("{\"error\":\"Orçamento não encontrado\"}");
                }
            }
        } catch (SQLException e) {
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            out.print("{\"error\":\"" + e.getMessage() + "\"}");
        }
    }
    
    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        
        PrintWriter out = response.getWriter();
        
        try {
            String body = request.getReader().lines().collect(Collectors.joining());
            Budget budget = gson.fromJson(body, Budget.class);
            
            budget.setCreatedAt(LocalDate.now());
            
            Budget created = budgetDAO.create(budget);
            
            response.setStatus(HttpServletResponse.SC_CREATED);
            out.print(gson.toJson(created));
        } catch (SQLException e) {
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            out.print("{\"error\":\"" + e.getMessage() + "\"}");
        }
    }
    
    @Override
    protected void doPut(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        
        PrintWriter out = response.getWriter();
        
        try {
            String body = request.getReader().lines().collect(Collectors.joining());
            Budget budget = gson.fromJson(body, Budget.class);
            
            Budget updated = budgetDAO.update(budget);
            out.print(gson.toJson(updated));
        } catch (SQLException e) {
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            out.print("{\"error\":\"" + e.getMessage() + "\"}");
        }
    }
    
    @Override
    protected void doDelete(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        
        PrintWriter out = response.getWriter();
        String pathInfo = request.getPathInfo();
        
        try {
            if (pathInfo != null && pathInfo.length() > 1) {
                Long id = Long.parseLong(pathInfo.substring(1));
                budgetDAO.delete(id);
                out.print("{\"success\":true}");
            } else {
                response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                out.print("{\"error\":\"ID não fornecido\"}");
            }
        } catch (SQLException e) {
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            out.print("{\"error\":\"" + e.getMessage() + "\"}");
        }
    }
}
