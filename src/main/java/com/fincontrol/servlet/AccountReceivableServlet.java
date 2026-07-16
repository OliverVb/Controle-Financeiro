package com.fincontrol.servlet;

import com.fincontrol.dao.AccountReceivableDAO;
import com.fincontrol.model.AccountReceivable;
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
 * Servlet para gerenciamento de contas a receber
 */
@WebServlet("/api/accounts-receivable/*")
public class AccountReceivableServlet extends HttpServlet {
    
    private final AccountReceivableDAO accountReceivableDAO = new AccountReceivableDAO();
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
                // Listar todos ou filtrar por status
                String status = request.getParameter("status");
                List<AccountReceivable> receivables;
                
                if (status != null && !status.isEmpty()) {
                    receivables = accountReceivableDAO.findByStatus(status);
                } else {
                    receivables = accountReceivableDAO.findAll();
                }
                
                out.print(gson.toJson(receivables));
            } else if (pathInfo.equals("/pending")) {
                // Listar pendentes
                List<AccountReceivable> pending = accountReceivableDAO.findByStatus("pending");
                out.print(gson.toJson(pending));
            } else if (pathInfo.equals("/overdue")) {
                // Listar vencidas
                List<AccountReceivable> overdue = accountReceivableDAO.findByStatus("overdue");
                out.print(gson.toJson(overdue));
            } else if (pathInfo.equals("/total")) {
                // Total a receber
                List<AccountReceivable> pending = accountReceivableDAO.findByStatus("pending");
                BigDecimal total = pending.stream()
                        .map(AccountReceivable::getAmount)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
                out.print("{\"total\":" + total + "}");
            } else {
                // Buscar por ID
                Long id = Long.parseLong(pathInfo.substring(1));
                AccountReceivable receivable = accountReceivableDAO.findById(id);
                
                if (receivable != null) {
                    out.print(gson.toJson(receivable));
                } else {
                    response.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    out.print("{\"error\":\"Conta a receber não encontrada\"}");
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
            // Verificar se é ação de recebimento
            if (pathInfo != null && pathInfo.matches("/\\d+/receive")) {
                Long id = Long.parseLong(pathInfo.split("/")[1]);
                String body = request.getReader().lines().collect(Collectors.joining());
                
                AccountReceivable receivable = accountReceivableDAO.findById(id);
                if (receivable != null) {
                    // Parse do JSON para pegar data e valor
                    var jsonObj = gson.fromJson(body, java.util.Map.class);
                    LocalDate receivedDate = LocalDate.parse((String) jsonObj.get("receivedDate"));
                    BigDecimal receivedAmount = new BigDecimal(jsonObj.get("receivedAmount").toString());
                    
                    receivable.setStatus("received");
                    receivable.setReceivedDate(receivedDate);
                    receivable.setReceivedAmount(receivedAmount);
                    accountReceivableDAO.update(receivable);
                    
                    out.print(gson.toJson(receivable));
                } else {
                    response.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    out.print("{\"error\":\"Conta não encontrada\"}");
                }
            } else {
                // Criar nova conta a receber
                String body = request.getReader().lines().collect(Collectors.joining());
                AccountReceivable receivable = gson.fromJson(body, AccountReceivable.class);
                
                receivable.setStatus("pending");
                receivable.setCreatedAt(LocalDate.now());
                
                AccountReceivable created = accountReceivableDAO.create(receivable);
                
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
            AccountReceivable receivable = gson.fromJson(body, AccountReceivable.class);
            
            AccountReceivable updated = accountReceivableDAO.update(receivable);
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
                accountReceivableDAO.delete(id);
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
