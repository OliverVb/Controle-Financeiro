package com.fincontrol.servlet;

import com.fincontrol.dao.BankAccountDAO;
import com.fincontrol.model.BankAccount;
import com.google.gson.Gson;

import javax.servlet.ServletException;
import javax.servlet.annotation.WebServlet;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.PrintWriter;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Servlet para API de Contas Bancárias
 */
@WebServlet("/api/bank-accounts/*")
public class BankAccountServlet extends HttpServlet {
    
    private BankAccountDAO bankAccountDAO = new BankAccountDAO();
    private Gson gson = new Gson();
    
    @Override
    protected void doGet(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        setCorsHeaders(response);
        response.setContentType("application/json;charset=UTF-8");
        
        String pathInfo = request.getPathInfo();
        
        try {
            if (pathInfo == null || pathInfo.equals("/")) {
                String type = request.getParameter("type");
                List<BankAccount> accounts;
                
                if (type != null && !type.isEmpty()) {
                    accounts = bankAccountDAO.findByType(type);
                } else {
                    accounts = bankAccountDAO.findAll();
                }
                writeJson(response, accounts);
                
            } else if (pathInfo.equals("/total")) {
                BigDecimal total = bankAccountDAO.getTotalBalance();
                writeJson(response, Map.of("total", total));
                
            } else {
                String id = pathInfo.substring(1);
                BankAccount account = bankAccountDAO.findById(id);
                
                if (account != null) {
                    writeJson(response, account);
                } else {
                    response.setStatus(HttpServletResponse.SC_NOT_FOUND);
                    writeJson(response, Map.of("error", "Conta não encontrada"));
                }
            }
        } catch (Exception e) {
            response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
            writeJson(response, Map.of("error", e.getMessage()));
        }
    }
    
    @Override
    protected void doPost(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        setCorsHeaders(response);
        response.setContentType("application/json;charset=UTF-8");
        
        try {
            String json = readBody(request);
            BankAccount account = gson.fromJson(json, BankAccount.class);
            
            if (account.getCurrentBalance() == null) {
                account.setCurrentBalance(account.getInitialBalance());
            }
            account.setActive(true);
            
            bankAccountDAO.save(account);
            
            response.setStatus(HttpServletResponse.SC_CREATED);
            writeJson(response, account);
            
        } catch (Exception e) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            writeJson(response, Map.of("error", e.getMessage()));
        }
    }
    
    @Override
    protected void doPut(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        setCorsHeaders(response);
        response.setContentType("application/json;charset=UTF-8");
        
        try {
            String json = readBody(request);
            BankAccount account = gson.fromJson(json, BankAccount.class);
            bankAccountDAO.update(account);
            
            writeJson(response, account);
            
        } catch (Exception e) {
            response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
            writeJson(response, Map.of("error", e.getMessage()));
        }
    }
    
    @Override
    protected void doDelete(HttpServletRequest request, HttpServletResponse response) 
            throws ServletException, IOException {
        
        setCorsHeaders(response);
        response.setContentType("application/json;charset=UTF-8");
        
        String pathInfo = request.getPathInfo();
        
        try {
            if (pathInfo != null && pathInfo.length() > 1) {
                String id = pathInfo.substring(1);
                bankAccountDAO.delete(id);
                writeJson(response, Map.of("success", true));
            } else {
                response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
                writeJson(response, Map.of("error", "ID não informado"));
            }
        } catch (Exception e) {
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
        response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    
    private String readBody(HttpServletRequest request) throws IOException {
        StringBuilder sb = new StringBuilder();
        BufferedReader reader = request.getReader();
        String line;
        while ((line = reader.readLine()) != null) {
            sb.append(line);
        }
        return sb.toString();
    }
    
    private void writeJson(HttpServletResponse response, Object obj) throws IOException {
        PrintWriter out = response.getWriter();
        out.print(gson.toJson(obj));
        out.flush();
    }
}
