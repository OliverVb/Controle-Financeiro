package com.fincontrol.servlet;

import com.fincontrol.dao.FinancialGoalDAO;
import com.fincontrol.model.FinancialGoal;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;

import javax.servlet.ServletException;
import javax.servlet.annotation.WebServlet;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.PrintWriter;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Servlet para gerenciamento de metas financeiras
 */
@WebServlet("/api/goals/*")
public class FinancialGoalServlet extends HttpServlet {
    
    private final FinancialGoalDAO goalDAO = new FinancialGoalDAO();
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
                // Listar todas ou filtrar por status
                String status = request.getParameter("status");
                List<FinancialGoal> goals;
                
                if (status != null && !status.isEmpty()) {
                    goals = goalDAO.findByStatus(status);
                } else {
                    goals = goalDAO.findAll();
                }
                
                out.print(gson.toJson(goals));
            } else if (pathInfo.equals("/active")) {
                // Listar metas ativas
                List<FinancialGoal> activeGoals = goalDAO.findByStatus("active");
                out.print(gson.toJson(activeGoals));
            } else if (pathInfo.equals("/completed")) {
                // Listar metas concluídas
                List<FinancialGoal> completedGoals = goalDAO.findByStatus("completed");
                out.print(gson.toJson(completedGoals));
            } else {
                // Buscar por ID
                Long id = Long.parseLong(pathInfo.substring(1));
                FinancialGoal goal = goalDAO.findById(id);
                
                if (goal != null) {
                    out.print(gson.toJson(goal));
                } else {
                    response.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    out.print("{\"error\":\"Meta não encontrada\"}");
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
        String pathInfo = request.getPathInfo();
        
        try {
            // Verificar se é ação de adicionar valor
            if (pathInfo != null && pathInfo.matches("/\\d+/add")) {
                Long id = Long.parseLong(pathInfo.split("/")[1]);
                String body = request.getReader().lines().collect(Collectors.joining());
                
                FinancialGoal goal = goalDAO.findById(id);
                if (goal != null) {
                    var jsonObj = gson.fromJson(body, java.util.Map.class);
                    BigDecimal amount = new BigDecimal(jsonObj.get("amount").toString());
                    
                    BigDecimal newAmount = goal.getCurrentAmount().add(amount);
                    goal.setCurrentAmount(newAmount);
                    
                    // Verificar se atingiu a meta
                    if (newAmount.compareTo(goal.getTargetAmount()) >= 0) {
                        goal.setStatus("completed");
                    }
                    
                    goalDAO.update(goal);
                    
                    out.print(gson.toJson(goal));
                } else {
                    response.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    out.print("{\"error\":\"Meta não encontrada\"}");
                }
            } else {
                // Criar nova meta
                String body = request.getReader().lines().collect(Collectors.joining());
                FinancialGoal goal = gson.fromJson(body, FinancialGoal.class);
                
                goal.setStatus("active");
                goal.setCreatedAt(LocalDate.now());
                
                if (goal.getCurrentAmount() == null) {
                    goal.setCurrentAmount(BigDecimal.ZERO);
                }
                
                FinancialGoal created = goalDAO.create(goal);
                
                response.setStatus(HttpServletResponse.SC_CREATED);
                out.print(gson.toJson(created));
            }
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
            FinancialGoal goal = gson.fromJson(body, FinancialGoal.class);
            
            FinancialGoal updated = goalDAO.update(goal);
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
                goalDAO.delete(id);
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
